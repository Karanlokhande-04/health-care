import 'dotenv/config';
import { buildApp } from './app.js';
import { loadEnv } from './config/env.js';
import { checkDbHealth, closePool, getPool } from './db/pool.js';
import { PostgresOpdRepository } from './repositories/postgres.js';

async function start(): Promise<void> {
  const env = loadEnv();
  const pool = getPool(env);
  const repo = new PostgresOpdRepository(pool);

  const app = await buildApp({
    env,
    repo,
    checkDb: () => checkDbHealth(pool),
  });

  let shuttingDown = false;
  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info({ signal }, 'Graceful shutdown initiated');
    try {
      await app.close();
      await closePool();
      app.log.info({ signal }, 'Graceful shutdown complete');
      process.exit(0);
    } catch (err) {
      app.log.error({ err, signal }, 'Error during graceful shutdown');
      process.exit(1);
    }
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  await app.listen({ host: env.API_HOST, port: env.API_PORT });
}

start().catch((err: unknown) => {
  console.error(
    JSON.stringify({
      event: 'api.startup.failed',
      error: err instanceof Error ? err.message : String(err),
    })
  );
  process.exit(1);
});
