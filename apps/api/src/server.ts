import { buildApp } from './app.js';
import { readEnvironment } from './config/env.js';
import { createDatabase } from './db/client.js';

async function main() {
  const env = readEnvironment();
  const database = createDatabase(env.DATABASE_URL);
  const app = await buildApp(env, database.check, database.db);
  database.pool.on('error', () => app.log.error('Idle database connection failed'));
  app.addHook('onClose', async () => { await database.close(); });
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => { void app.close().catch(() => { process.exitCode = 1; }); });
  }
  await app.listen({ host: env.HOST, port: env.PORT });
}
main().catch(() => {
  console.error('Server gagal dimulai. Periksa .env, build frontend produksi, dan ketersediaan port.');
  process.exitCode = 1;
});
