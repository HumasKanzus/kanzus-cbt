import { randomBytes } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { createDatabase } from '../src/db/client.js';
import { readEnvironment } from '../src/config/env.js';
import { AuthRepository } from '../src/modules/auth/auth.repository.js';
import { hashPassword } from '../src/modules/auth/password.js';
import type { Role } from '@kanzus/shared';

export async function createTestDatabase() {
  const env = readEnvironment();
  const schema = `phase1_test_${randomBytes(8).toString('hex')}`;
  const admin = new Pool({ connectionString: env.DATABASE_URL });
  const client = await admin.connect();
  let created = false;
  try {
    await client.query('begin');
    await client.query(`create schema "${schema}"`);
    await client.query(`set local search_path to "${schema}", pg_catalog`);
    const folder = fileURLToPath(new URL('../drizzle/', import.meta.url));
    for (const file of (await readdir(folder)).filter(f => /^\d+_.*\.sql$/.test(f)).sort()) {
      // Recreate the exact reviewed migrations in a disposable schema, including FK targets and enum.
      const migration = (await readFile(`${folder}/${file}`, 'utf8')).replaceAll('"public".', `"${schema}".`);
      for (const statement of migration.split('--> statement-breakpoint').filter(s => s.trim())) await client.query(statement);
    }
    await client.query('commit'); created = true;
  } catch (error) { await client.query('rollback'); throw error; }
  finally { client.release(); if (!created) await admin.end(); }
  const connection = new URL(env.DATABASE_URL);
  connection.searchParams.set('options', `-c search_path=${schema},public`);
  const database = createDatabase(connection.href);
  const repo = new AuthRepository(database.db);
  const password = `Test-${randomBytes(24).toString('hex')}`;
  const passwordHash = await hashPassword(password);
  const unitA = await repo.insertUnit({ code: 'TEST-A', name: 'Unit Pengujian A' });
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
    env: { ...env, NODE_ENV: 'test' as const, HTTP_LAN_MODE: true, SESSION_COOKIE_SECURE: false }, connectionString: connection.href,
    schema, database, repo, password, accounts, unitA, unitB,
    async close() {
      await database.close();
      // This generated, strictly validated schema belongs only to this test run.
      if (!/^phase1_test_[a-f0-9]{16}$/.test(schema)) throw new Error('Unsafe test schema name');
      try { await admin.query(`drop schema "${schema}" cascade`); } finally { await admin.end(); }
    },
  };
}
