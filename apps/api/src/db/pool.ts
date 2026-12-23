import pg from 'pg';
import { loadEnv, type AppEnv } from '../config/env.js';

const { Pool } = pg;

export type DbPool = pg.Pool;
export type DbPoolClient = pg.PoolClient;

export interface DbHealthResult {
  ok: boolean;
  latencyMs: number;
  error?: string;
}

let singletonPool: DbPool | undefined;

/**
 * Create a pg.Pool tuned for constrained single-node deployments (e.g. B1s 1 GB RAM).
 * Always forces UTC session timezone so TIMESTAMPTZ handling is deterministic.
 */
export function createPool(env: AppEnv): DbPool {
  return new Pool({
    connectionString: env.DATABASE_URL,
    max: env.DB_POOL_MAX,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 15_000,
    options: '-c timezone=UTC',
    application_name: 'vitalcare-api',
  });
}

export function getPool(env?: AppEnv): DbPool {
  if (!singletonPool) {
    singletonPool = createPool(env ?? loadEnv());
  }
  return singletonPool;
}

export async function checkDbHealth(pool?: DbPool): Promise<DbHealthResult> {
  const target = pool ?? getPool();
  const startedAt = performance.now();
  try {
    await target.query('SELECT 1');
    return {
      ok: true,
      latencyMs: Math.round((performance.now() - startedAt) * 100) / 100,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.round((performance.now() - startedAt) * 100) / 100,
      error: err instanceof Error ? err.message : 'Database health check failed',
    };
  }
}

export async function closePool(): Promise<void> {
  if (!singletonPool) {
    return;
  }
  const poolToClose = singletonPool;
  singletonPool = undefined;
  await poolToClose.end();
}
