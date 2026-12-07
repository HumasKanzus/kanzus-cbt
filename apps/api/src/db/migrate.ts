import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import { createDatabase } from './client.js';
import { readEnvironment } from '../config/env.js';

const database = createDatabase(readEnvironment().DATABASE_URL);
try {
  await migrate(database.db, { migrationsFolder: fileURLToPath(new URL('../../drizzle/', import.meta.url)) });
  console.log('Migration berhasil.');
} catch {
  console.error('Migration gagal. Periksa PostgreSQL, kredensial, dan hak akses database.');
  process.exitCode = 1;
} finally { await database.close(); }
