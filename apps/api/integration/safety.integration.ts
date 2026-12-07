import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestPool } from './support/verified-pool.js';
import { createTestDatabase } from './test-database.js';
import { readTestConfig, verifyDatabase, TestBlocked } from './support/database-safety.js';
import { startTestServers } from './support/server.js';
import { createArtifacts } from './support/artifacts.js';
import { withCleanup, acquireFixtures, closeFixtures } from './support/lifecycle.js';

test('real disposable database: cleanup on migration/seed/startup/test failure and parallel ownership', async () => {
  const artifacts = await createArtifacts('isolation-database');
  let status: 'PASS' | 'FAIL' | 'BLOCKED' = 'FAIL';
  const checks: string[] = [];
  try {
  const config = readTestConfig();
  const pool = createTestPool(config);
  try {
    const client = await pool.connect();
    try { await verifyDatabase(client,config); } finally { client.release(); }
    const schemas = async () => (await pool.query<{nspname:string}>("SELECT nspname FROM pg_namespace WHERE nspname LIKE 'phase1_test_%' ORDER BY nspname")).rows.map(r=>r.nspname);
    const before = await schemas();
    // Live unsafe-role/identity checks use only this disposable database, never an operational target.
    const c = await pool.connect();
    try { await assert.rejects(verifyDatabase(c, { ...config, target: { ...config.target, serverAddress: '::1' } }), /BLOCKED/); }
    finally { c.release(); }
    assert.deepEqual(await schemas(), before);
    for (const hook of ['afterMigration','duringSeed'] as const) {
      await assert.rejects(createTestDatabase({ [hook]: async () => { throw new Error('injected failure'); } }), /fixture gagal/);
      assert.deepEqual(await schemas(), before);
    }
    for (const phase of ['startup','test']) {
      await assert.rejects(withCleanup(async cleanup => {
        const fixture = await createTestDatabase(); cleanup.add(() => fixture.close()); throw new Error(phase);
      }), new RegExp(phase));
      assert.deepEqual(await schemas(), before);
    }
    for (const scenario of ['A succeeds B fails','A fails B succeeds','both fail','both succeed','reverse completion','cleanup fails']) {
      const successful: Awaited<ReturnType<typeof createTestDatabase>>[] = [];
      const factories = [0,1].map(index => async () => {
        if (scenario === 'reverse completion' && index === 0) await new Promise(r=>setTimeout(r,20));
        if (scenario === 'both fail' || scenario === 'A succeeds B fails' && index === 1 || scenario === 'A fails B succeeds' && index === 0 || scenario === 'cleanup fails' && index === 1) throw new Error('injected acquisition failure');
        const fixture = await createTestDatabase(); successful.push(fixture);
        if (scenario === 'cleanup fails') return { ...fixture, close: async () => { await fixture.close(); throw new Error('injected cleanup reporting failure'); } };
        return fixture;
      });
      if (['both succeed','reverse completion'].includes(scenario)) {
        const fixtures = await acquireFixtures(factories);
        try {
          assert.notEqual(fixtures[0]!.schema,fixtures[1]!.schema);
          await fixtures[0]!.close(); assert.equal((await fixtures[1]!.repo.allUnits()).length,2);
        } finally { await closeFixtures(fixtures); }
      } else {
        await assert.rejects(acquireFixtures(factories), /inisialisasi paralel gagal/);
      }
      assert.deepEqual(await schemas(),before);
    }
    // Actual child API uses testing preload. A mismatched live identity blocks its database pool.
    await withCleanup(async cleanup => {
      const fixture = await createTestDatabase(); cleanup.add(()=>fixture.close());
      const old = process.env.TEST_DATABASE_ALLOWED_TARGETS;
      try {
        process.env.TEST_DATABASE_ALLOWED_TARGETS=JSON.stringify([{...config.target,serverAddress:'::1'}]);
        const origin=await startTestServers(cleanup,fixture.connectionString);
        assert.equal((await fetch(`${origin}/api/ready`)).status,503);
        assert.equal((await fetch(`${origin}/api/auth/session`)).status,500);
        const count=await fixture.database.pool.query('SELECT count(*)::int AS count FROM auth_sessions');
        assert.equal(count.rows[0].count,0);
      } finally { process.env.TEST_DATABASE_ALLOWED_TARGETS=old; }
    });
    assert.deepEqual(await schemas(),before);
    checks.push('real database failure cleanup and parallel fixture ownership');
    status = 'PASS';
  } finally { await pool.end(); }
  } catch (error) {
    status = error instanceof TestBlocked ? 'BLOCKED' : 'FAIL';
    throw new Error(`${status}: safety database verification gagal; detail sensitif disembunyikan.`);
  } finally { await artifacts.finish(status, checks, 1); }
});
