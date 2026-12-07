import { createDatabase } from './client.js';
import { readEnvironment } from '../config/env.js';
const database = createDatabase(readEnvironment().DATABASE_URL);
try {
  await database.check();
  console.log('PostgreSQL terhubung melalui Drizzle (SELECT 1).');
} catch {
  console.error('PostgreSQL belum terhubung. Periksa service, DATABASE_URL, dan hak akses.');
  process.exitCode = 1;
} finally { await database.close(); }
