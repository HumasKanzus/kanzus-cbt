import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readTestConfig, verifyIdentity, verifyDatabase, type DatabaseIdentity } from '../integration/support/database-safety.js';
import { Cleanup, withCleanup, newFixtureSchema, fixtureIdentifier, fixtureMigration } from '../integration/support/lifecycle.js';
const target = { host: 'localhost', port: 5432, database: 'kanzus_cbt_test', role: 'kanzus_test', serverAddress: '127.0.0.1', serverPort: 5432 };
const values = { DATABASE_URL: 'postgresql://app@localhost/kanzus_cbt', TEST_DATABASE_URL: 'postgresql://kanzus_test@localhost/kanzus_cbt_test', TEST_DATABASE_ALLOWED_TARGETS: JSON.stringify([target]) };
const good: DatabaseIdentity = { database: target.database, role: target.role, session_role: target.role, address: target.serverAddress, port: 5432, dangerous: false, can_create: true, public_create: false, other_access: false };
test('testing configuration fails closed without required settings or with malformed URLs', () => {
  for (const TEST_DATABASE_URL of [undefined, '', 'not-a-url', 'https://secret@host/test', 'postgresql://u@host/test?options=secret']) assert.throws(() => readTestConfig({ ...values, TEST_DATABASE_URL }), /BLOCKED/);
  assert.throws(() => readTestConfig({ ...values, TEST_DATABASE_ALLOWED_TARGETS: '' }), /BLOCKED/);
  assert.throws(() => readTestConfig({ ...values, DATABASE_URL: '' }), /BLOCKED/);
});
test('operational database is denied regardless of credentials, host alias, IPv4 or IPv6', () => {
  for (const host of ['localhost','127.0.0.1','[::1]','alias.example']) assert.throws(() => readTestConfig({ ...values, TEST_DATABASE_URL: `postgresql://different:secret@${host}/kanzus_cbt` }), /BLOCKED/);
  assert.throws(() => readTestConfig({ ...values, DATABASE_URL: 'postgresql://app@other/kanzus_cbt_test' }), /BLOCKED/);
});
test('explicit allowlist denies system databases, different endpoints and ambiguous targets', () => {
  for (const database of ['postgres','template0','template1','unapproved']) assert.throws(() => readTestConfig({ ...values, TEST_DATABASE_URL: `postgresql://kanzus_test@localhost/${database}` }), /BLOCKED/);
  assert.throws(() => readTestConfig({ ...values, TEST_DATABASE_URL: 'postgresql://kanzus_test@127.0.0.1/kanzus_cbt_test' }), /BLOCKED/);
  assert.throws(() => readTestConfig({ ...values, TEST_DATABASE_ALLOWED_TARGETS: JSON.stringify([target,target]) }), /BLOCKED/);
  assert.equal(readTestConfig(values).target.database, target.database);
});
test('live identity checks address, database, role, privilege and isolation', () => {
  verifyIdentity(good, target);
  for (const patch of [{database:'other'}, {address:'::1'}, {address:null}, {port:1234}, {role:'app'}, {session_role:'admin'}, {dangerous:true}, {can_create:false}, {public_create:true}, {other_access:true}]) assert.throws(() => verifyIdentity({ ...good, ...patch } as DatabaseIdentity, target), /BLOCKED/);
});
test('unsafe live identity is rejected with only read-only queries and no credential leak', async () => {
  const queries: string[] = [];
  const fake = { async query(sql: string) { queries.push(sql); return { rows: [{ ...good, dangerous: true }] }; } };
  await assert.rejects(verifyDatabase(fake as never, readTestConfig(values)), /BLOCKED/);
  assert.ok(queries.every(q => /^(BEGIN READ ONLY|SELECT|ROLLBACK)/.test(q)));
  assert.ok(!queries.some(q => /CREATE SCHEMA|DROP SCHEMA/.test(q)));
  assert.throws(() => readTestConfig({ ...values, TEST_DATABASE_URL: 'postgresql://secret:password@bad/bad' }), e => !String(e).includes('password'));
});
test('fixture cleanup covers initialization, startup and test errors and runs LIFO', async () => {
  for (const phase of ['migration','seed','startup','test']) {
    const calls: string[] = [];
    await assert.rejects(withCleanup(async cleanup => { cleanup.add(async () => { calls.push('schema'); }); cleanup.add(async () => { calls.push('connection'); }); throw new Error(phase); }), new RegExp(phase));
    assert.deepEqual(calls, ['connection','schema']);
  }
});
test('cleanup failure is explicit, other cleanup still runs and close is idempotent', async () => {
  const cleanup = new Cleanup(); let ran = false;
  cleanup.add(async () => { ran = true; }); cleanup.add(async () => { throw new Error('private'); });
  await assert.rejects(cleanup.close(), /cleanup/); assert.equal(ran,true); await cleanup.close();
});
test('parallel fixtures have unique identifiers and cannot clean another run', async () => {
  const ids = await Promise.all(Array.from({ length: 100 }, async () => newFixtureSchema()));
  assert.equal(new Set(ids).size,100); ids.forEach(fixtureIdentifier);
  assert.throws(() => fixtureIdentifier('public')); assert.throws(() => fixtureIdentifier('phase1_test_bad;drop'));
  const sql = fixtureMigration('CREATE TYPE "public"."user_role" AS ENUM(\'A\');',ids[0]!);
  assert.ok(!sql.includes('"public".')); assert.ok(sql.includes(ids[0]!));
  assert.throws(() => fixtureMigration('SELECT * FROM "outside"."table"',ids[0]!));
});

test('parallel artifact runs preserve prior evidence and include required metadata', async () => {
  const { createArtifacts } = await import('../integration/support/artifacts.js');
  const { readFile } = await import('node:fs/promises');
  const [first, second] = await Promise.all([createArtifacts('artifact-safety'),createArtifacts('artifact-safety')]);
  assert.notEqual(first.directory,second.directory);
  await first.finish('PASS',['artifact isolation'],1);
  const original = await readFile(`${first.directory}/report.json`,'utf8');
  await second.finish('BLOCKED',[],1);
  assert.equal(await readFile(`${first.directory}/report.json`,'utf8'),original);
  const report = JSON.parse(await readFile(`${second.directory}/report.json`,'utf8'));
  for (const key of ['runId','timestamp','commit','os','node','browser','mode','counts']) assert.ok(key in report);
  assert.deepEqual(report.counts,{PASS:0,FAIL:0,BLOCKED:1,NOT_RUN:0});
});
