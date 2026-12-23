import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import { closePool, getPool, type DbPool } from './pool.js';

const MIGRATIONS_ADVISORY_LOCK_KEY = 73_012_401;

export interface MigrationResult {
  applied: string[];
  skipped: string[];
}

export async function runMigrations(
  pool?: DbPool,
  migrationsDir?: string,
): Promise<MigrationResult> {
  const targetPool = pool ?? getPool();
  const dir =
    migrationsDir ?? fileURLToPath(new URL('./migrations', import.meta.url));

  const entries = await readdir(dir, { withFileTypes: true });
  const sqlFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const client = await targetPool.connect();
  const applied: string[] = [];
  const skipped: string[] = [];

  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATIONS_ADVISORY_LOCK_KEY]);

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename   TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    const existingRows = await client.query<{ filename: string }>(
      'SELECT filename FROM schema_migrations ORDER BY filename ASC',
    );
    const alreadyApplied = new Set(existingRows.rows.map((row) => row.filename));

    for (const filename of sqlFiles) {
      if (alreadyApplied.has(filename)) {
        skipped.push(filename);
        continue;
      }

      const filePath = path.join(dir, filename);
      const sql = await readFile(filePath, 'utf8');

      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (filename) VALUES ($1)',
          [filename],
        );
        await client.query('COMMIT');
        applied.push(filename);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(
          `Migration "${filename}" failed: ${err instanceof Error ? err.message : String(err)}`,
          { cause: err },
        );
      }
    }

    return { applied, skipped };
  } finally {
    try {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATIONS_ADVISORY_LOCK_KEY]);
    } catch {
      // Lock is released automatically when connection closes.
    }
    client.release();
  }
}

async function main(): Promise<void> {
  const result = await runMigrations();
  console.log(
    JSON.stringify({
      event: 'db.migrate.complete',
      applied: result.applied,
      skipped: result.skipped,
    }),
  );
  await closePool();
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  main().catch(async (err: unknown) => {
    console.error(
      JSON.stringify({
        event: 'db.migrate.failed',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    await closePool().catch(() => undefined);
    process.exit(1);
  });
}
