import type { PoolClient } from 'pg';
import { randomBytes } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as dbSchema from '../src/db/schema.js';
import { createTestPool } from './support/verified-pool.js';
import { readEnvironment } from '../src/config/env.js';
import { AuthRepository } from '../src/modules/auth/auth.repository.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { readTestConfig, verifyDatabase, TestBlocked } from './support/database-safety.js';
import { createArtifacts } from './support/artifacts.js';
import { Cleanup, newFixtureSchema, fixtureIdentifier, fixtureMigration } from './support/lifecycle.js';
import type { Role } from '@kanzus/shared';

export async function createTestDatabase(hooks: { beforeMigration?: (file: string, client: PoolClient) => Promise<void>; parentRunId?: string; afterMigration?: () => Promise<void>; duringSeed?: () => Promise<void> } = {}) {
  const config = readTestConfig();
  const env = readEnvironment();
  const schema = newFixtureSchema();
  const identifier = fixtureIdentifier(schema);
  const artifacts = await createArtifacts('fixture-lifecycle');
  await artifacts.recordFixture(schema, { database: config.target.database, role: config.target.role, host: config.target.host, port: config.target.port }, hooks.parentRunId);
  const admin = createTestPool(config, { connectionTimeoutMillis: 3000 });
  const cleanup = new Cleanup();
  cleanup.add(() => admin.end());
  try {
  let client;
  try { client = await admin.connect(); } catch { throw new TestBlocked('Koneksi database testing tidak tersedia.'); }
  try {
    await verifyDatabase(client, config);
    await client.query('begin');
    await client.query(`create schema ${identifier}`);
    // DDL transaction rollback covers migration failure; cleanup covers committed schema/seeding.
    cleanup.add(async () => { await admin.query(`drop schema if exists ${identifier} cascade`); });
    await client.query(`set local search_path to ${identifier}, pg_catalog`);
    const folder = fileURLToPath(new URL('../drizzle/', import.meta.url));
    for (const file of (await readdir(folder)).filter(f => /^\d+_.*\.sql$/.test(f)).sort()) {
      await hooks.beforeMigration?.(file, client);
      // Recreate the exact reviewed migrations in a disposable schema, including FK targets and enum.
      const migration = fixtureMigration(await readFile(`${folder}/${file}`, 'utf8'), schema);
      for (const statement of migration.split('--> statement-breakpoint').filter(s => s.trim())) await client.query(statement);
    }
    await hooks.afterMigration?.();
    await client.query('commit');
  } catch (error) { await client.query('rollback'); throw error; }
  finally { client.release(); }
  const connection = new URL(config.connectionString);
  connection.searchParams.set('options', `-c search_path=${schema},pg_catalog`);
  const pool = createTestPool(config, { connectionString: connection.href, max: 10, connectionTimeoutMillis: 3000 });
  const database = { pool, db: drizzle(pool, { schema: dbSchema }), check: async () => { await pool.query('SELECT 1'); }, close: () => pool.end() };
  cleanup.add(() => database.close());
  const repo = new AuthRepository(database.db);
  const password = `Test-${randomBytes(24).toString('hex')}`;
  const passwordHash = await hashPassword(password);
  const unitA = await repo.insertUnit({ code: 'TEST-A', name: 'Unit Pengujian A' });
  await hooks.duringSeed?.();
  const unitB = await repo.insertUnit({ code: 'TEST-B', name: 'Unit Pengujian B' });
  const accounts: Record<string, Awaited<ReturnType<typeof repo.insertUser>>> = {};
  for (const [name, role, units] of [
    ['super', 'SUPER_ADMIN', []], ['super2', 'SUPER_ADMIN', []], ['admina', 'ADMIN_UNIT', [unitA.id]], ['adminb', 'ADMIN_UNIT', [unitB.id]], ['adminmulti', 'ADMIN_UNIT', [unitA.id, unitB.id]],
    ['teachera', 'TEACHER', [unitA.id]], ['teacherb', 'TEACHER', [unitB.id]], ['teachermulti', 'TEACHER', [unitA.id, unitB.id]], ['studenta', 'STUDENT', [unitA.id]], ['studentb', 'STUDENT', [unitB.id]],
  ] satisfies Array<[string, Role, string[]]>) {
    const user = await repo.insertUser({ username: name, displayName: `Pengujian ${name}`, role, passwordHash, mustChangePassword: false });
    accounts[name] = user;
    await repo.replaceMemberships(user.id, units.map(unitId => ({ unitId, nis: role === 'STUDENT' ? 'NIS-001' : null, assignments: role === 'TEACHER' ? ['Kelas VII', 'Matematika'] : [] })));
  }
  return {
    env: { ...env, DATABASE_URL: connection.href, NODE_ENV: 'test' as const, HTTP_LAN_MODE: true, SESSION_COOKIE_SECURE: false }, connectionString: connection.href,
    schema, database, repo, password, accounts, unitA, unitB,
    async close() {
      try { await cleanup.close(); await artifacts.finish('PASS', ['fixture cleanup'], 1); }
      catch { await artifacts.finish('FAIL', [], 1); throw new Error('FAIL: cleanup fixture gagal.'); }
    },
  };
  } catch (error) {
    try { await cleanup.close(); } catch { await artifacts.finish('FAIL', [], 1); throw new Error('FAIL: cleanup fixture gagal.'); }
    await artifacts.finish(error instanceof TestBlocked ? 'BLOCKED' : 'FAIL', [], 1);
    if (error instanceof TestBlocked) throw error;
    throw new Error('FAIL: inisialisasi fixture gagal (detail sensitif disembunyikan).');
  }
}
