import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import * as schema from './schema.js';

export function createDatabase(connectionString: string) {
  const pool = new Pool({ connectionString, max: 10, connectionTimeoutMillis: 2000, idleTimeoutMillis: 30000, query_timeout: 2000, statement_timeout: 2000 });
  const db = drizzle(pool, { schema });
  return { pool, db, check: async () => { await db.execute(sql`select 1`); }, close: () => pool.end() };
}
