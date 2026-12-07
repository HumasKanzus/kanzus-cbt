import { Cleanup } from './support/lifecycle.js';
import { createArtifacts } from './support/artifacts.js';
import { TestBlocked } from './support/database-safety.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { FastifyInstance, HTTPMethods } from 'fastify';
import { sessionSchema, type SessionState } from '@kanzus/shared';
import { buildApp } from '../src/app.js';
import { tokenHash } from '../src/modules/auth/auth.service.js';
import { createTestDatabase } from './test-database.js';
import { envSchema } from '../src/config/env.js';
import { bootstrapAdmin } from '../src/modules/auth/bootstrap.service.js';
import { verifyPassword } from '../src/modules/auth/password.js';

let serial = 1;
class BrowserClient {
  cookie = ''; csrf = ''; readonly ip = `10.75.0.${serial++}`;
  constructor(readonly app: FastifyInstance) {}
  async call(method: HTTPMethods, url: string, payload?: unknown, headers: Record<string, string> = {}) {
    const response = await this.app.inject({ method, url, remoteAddress: this.ip, headers: { host: 'kanzus.test', origin: 'http://kanzus.test', 'content-type': 'application/json', cookie: this.cookie, 'x-csrf-token': this.csrf, ...headers }, ...(payload !== undefined ? { payload: JSON.stringify(payload) } : {}) });
    const cookies = response.headers['set-cookie'];
    const value = (Array.isArray(cookies) ? cookies : cookies ? [cookies] : []).find(c => c.startsWith('kanzus_session='));
    if (value) this.cookie = value.split(';')[0]!;
    if (response.statusCode === 200 && response.body) {
      const body = response.json<{ csrfToken?: string }>();
      if (body.csrfToken) this.csrf = body.csrfToken;
    }
    return response;
  }
  async init() { const res = await this.call('GET', '/api/auth/session'); assert.equal(res.statusCode, 200); return res; }
  async login(username: string, password: string): Promise<SessionState> { await this.init(); const res = await this.call('POST', '/api/auth/login', { username, password }); assert.equal(res.statusCode, 200); return sessionSchema.parse(res.json()); }
}
test('FASE 1 integration — real PostgreSQL, isolated schema', async t => {
  const artifacts = await createArtifacts('integration');
  const cleanup = new Cleanup();
  const checks: string[] = [];
  let status: 'PASS' | 'FAIL' | 'BLOCKED' = 'FAIL';
  try {
  const fixture = await createTestDatabase({ parentRunId: artifacts.runId });
  cleanup.add(() => fixture.close());
  const app = await buildApp(fixture.env, fixture.database.check, fixture.database.db);
  cleanup.add(() => app.close());
  const run = async (name: string, body: () => Promise<void>) => { let passed = false; await t.test(name, async () => { try { await body(); passed = true; } catch { throw new Error('FAIL: skenario integration gagal; detail sensitif disembunyikan.'); } }); if (!passed) throw new Error(`Integration scenario failed: ${name}`); checks.push(name); };
  const client = () => new BrowserClient(app);
  const { unitA, unitB, accounts, password, repo } = fixture;
  const sa = client(); const admin = client(); const teacher = client(); const student = client(); const otherStudent = client();
    await run('anonymous session is HttpOnly/Lax; opaque token stored only as a hash', async () => {
      const visitor = client(); const res = await visitor.init();
      const header = String(res.headers['set-cookie']);
      assert.match(header, /HttpOnly/i); assert.match(header, /SameSite=Lax/i); assert.ok(!/; Secure/i.test(header));
      const raw = visitor.cookie.split('=')[1]!;
      const stored = await repo.session(tokenHash(raw)); assert.ok(stored); assert.notEqual(stored.tokenHash, raw);
      assert.ok(!res.body.includes(raw));
    });
    await run('unauthenticated protected routes return 401', async () => {
      assert.equal((await client().call('GET', '/api/auth/me')).statusCode, 401);
      assert.equal((await client().call('GET', '/api/accounts')).statusCode, 401);
    });
    await run('HTTPS deployment issues Secure cookies while unsafe cookie configuration is rejected', async () => {
      assert.equal(envSchema.safeParse({ DATABASE_URL: 'postgresql://test:test@localhost/test', HTTP_LAN_MODE: 'false', SESSION_COOKIE_SECURE: 'false' }).success, false);
      const secureApp = await buildApp({ ...fixture.env, SESSION_COOKIE_SECURE: true, HTTP_LAN_MODE: false }, fixture.database.check, fixture.database.db);
      try {
        const response = await secureApp.inject('/api/auth/session');
        assert.match(String(response.headers['set-cookie']), /; Secure/i);
        assert.match(String(response.headers['set-cookie']), /HttpOnly/i);
      } finally { await secureApp.close(); }
    });
    await run('login is protected against missing CSRF, wrong origin and injected client role', async () => {
      const c = client(); await c.init();
      assert.equal((await c.call('POST', '/api/auth/login', { username: 'studenta', password }, { 'x-csrf-token': '' })).statusCode, 403);
      assert.equal((await c.call('POST', '/api/auth/login', { username: 'studenta', password }, { origin: 'http://evil.test' })).statusCode, 403);
      assert.equal((await c.call('POST', '/api/auth/login', { username: 'studenta', password, role: 'SUPER_ADMIN' })).statusCode, 400);
    });
    await run('unknown user and wrong password have identical generic login errors', async () => {
      const c = client(); await c.init();
      const unknown = await c.call('POST', '/api/auth/login', { username: 'does-not-exist', password });
      const wrong = await c.call('POST', '/api/auth/login', { username: 'studenta', password: 'incorrect-password-long' });
      assert.equal(unknown.statusCode, 401); assert.equal(wrong.statusCode, 401);
      assert.equal(unknown.json<{ error: { message: string } }>().error.message, wrong.json<{ error: { message: string } }>().error.message);
    });
    await run('all four roles authenticate using server-owned identity', async () => {
      assert.equal((await sa.login('super', password)).user!.role, 'SUPER_ADMIN');
      assert.equal((await admin.login('admina', password)).user!.role, 'ADMIN_UNIT');
      assert.equal((await teacher.login('teachera', password)).user!.role, 'TEACHER');
      assert.equal((await student.login('studenta', password)).user!.role, 'STUDENT');
      await otherStudent.login('studentb', password);
    });
    await run('successful login rotates the pre-authentication session', async () => {
      const c = client(); await c.init(); const old = c.cookie;
      const res = await c.call('POST', '/api/auth/login', { username: 'super2', password }); assert.equal(res.statusCode, 200); assert.notEqual(c.cookie, old);
      const stale = client(); stale.cookie = old; assert.equal((await stale.call('GET', '/api/auth/me')).statusCode, 401);
    });
    await run('multi-unit selection only accepts a server-authorized unit', async () => {
      const multi = client(); const state = await multi.login('adminmulti', password);
      assert.equal(state.units.length, 2); assert.equal(state.selectedUnitId, null);
      assert.equal((await multi.call('POST', '/api/auth/select-unit', { unitId: unitB.id })).statusCode, 200);
      assert.equal((await admin.call('POST', '/api/auth/select-unit', { unitId: unitB.id })).statusCode, 403);
    });
    await run('only Super Admin can register a unit and duplicate unit codes are rejected', async () => {
      assert.equal((await admin.call('POST', '/api/units', { code: 'EXTRA', name: 'Unit Pengujian Tambahan' })).statusCode, 403);
      assert.equal((await sa.call('POST', '/api/units', { code: 'EXTRA', name: 'Unit Pengujian Tambahan' })).statusCode, 201);
      assert.equal((await sa.call('POST', '/api/units', { code: 'EXTRA', name: 'Duplikat' })).statusCode, 409);
    });
    await run('Super Admin crosses units; teachers/students cannot cross units', async () => {
      assert.equal((await sa.call('GET', `/api/units/${unitB.id}/me`)).statusCode, 200);
      assert.equal((await teacher.call('GET', `/api/units/${unitB.id}/me`)).statusCode, 403);
      assert.equal((await student.call('GET', `/api/units/${unitB.id}/me`)).statusCode, 403);
      assert.equal((await admin.call('GET', `/api/units/${unitB.id}/me`)).statusCode, 403);
    });
    await run('student sees own NIS; teacher sees only own assignments', async () => {
      const pupil = await student.call('GET', `/api/units/${unitA.id}/me`);
      assert.equal(pupil.json<{ nis: string }>().nis, 'NIS-001');
      const own = await teacher.call('GET', `/api/units/${unitA.id}/me`);
      assert.deepEqual(own.json<{ assignments: string[] }>().assignments, ['Kelas VII', 'Matematika']);
      assert.equal((await student.call('GET', `/api/accounts/${accounts.studentb!.id}`)).statusCode, 403);
    });
    await run('teacher/student cannot manage accounts or read audit even with role spoofing', async () => {
      for (const c of [teacher, student]) {
        assert.equal((await c.call('GET', '/api/accounts', undefined, { 'x-role': 'SUPER_ADMIN' })).statusCode, 403);
        assert.equal((await c.call('GET', '/api/audit')).statusCode, 403);
      }
    });
    await run('authenticated mutations still require CSRF and cannot assign own role or assignments', async () => {
      assert.equal((await teacher.call('PATCH', '/api/auth/profile', { displayName: 'Teacher', assignments: ['Unassigned class'] })).statusCode, 400);
      assert.equal((await teacher.call('POST', '/api/auth/logout', {}, { 'x-csrf-token': '' })).statusCode, 403);
      assert.equal((await teacher.call('GET', '/api/auth/me')).statusCode, 200);
    });
    const account = (unitId: string, username: string, nis: string | null = 'NEW-001') => ({ username, displayName: `Akun ${username}`, role: nis === null ? 'TEACHER' : 'STUDENT', active: true, memberships: [{ unitId, nis, assignments: [] }], temporaryPassword: `Temporary-${randomBytes(18).toString('hex')}` });
    await run('Admin Unit cannot create privileged accounts or enroll outside own unit', async () => {
      assert.equal((await admin.call('POST', '/api/accounts', account(unitB.id, 'forbidden-b'))).statusCode, 403);
      assert.equal((await admin.call('POST', '/api/accounts', { ...account(unitA.id, 'forbidden-super', null), role: 'SUPER_ADMIN' })).statusCode, 403);
    });
    await run('authorized account creation works and weak temporary passwords are rejected', async () => {
      assert.equal((await admin.call('POST', '/api/accounts', { ...account(unitA.id, 'weak'), temporaryPassword: '123' })).statusCode, 400);
      assert.equal((await admin.call('POST', '/api/accounts', account(unitA.id, 'new-student'))).statusCode, 201);
    });
    await run('NIS is unique within a unit and may repeat in another unit', async () => {
      assert.equal((await sa.call('POST', '/api/accounts', account(unitA.id, 'duplicate-a', 'NIS-001'))).statusCode, 409);
      assert.equal((await sa.call('POST', '/api/accounts', account(unitB.id, 'same-nis-b', 'NEW-001'))).statusCode, 201);
    });
    await run('Admin Unit cannot mutate or reset cross-unit shared accounts', async () => {
      assert.equal((await admin.call('GET', `/api/accounts/${accounts.teachermulti!.id}`)).statusCode, 403);
      assert.equal((await admin.call('POST', `/api/accounts/${accounts.teacherb!.id}/reset-password`, { temporaryPassword: `Temporary-${randomBytes(18).toString('hex')}` })).statusCode, 403);
      const list = (await admin.call('GET', '/api/accounts')).json<{ accounts: Array<{ id: string }> }>().accounts;
      assert.ok(!list.some(u => u.id === accounts.teacherb!.id || u.id === accounts.teachermulti!.id));
    });
    await run('self privilege escalation and direct role payload updates are rejected', async () => {
      assert.equal((await admin.call('PATCH', '/api/auth/profile', { displayName: 'Admin', role: 'SUPER_ADMIN' })).statusCode, 400);
      assert.equal((await sa.call('PUT', `/api/accounts/${accounts.super!.id}`, { username: 'super', displayName: 'Super', role: 'STUDENT', active: true, memberships: [{ unitId: unitA.id, nis: 'ROOT', assignments: [] }] })).statusCode, 403);
    });
    await run('existing sessions re-read server role on every request', async () => {
      await repo.updateUser(accounts.admina!.id, { role: 'STUDENT' });
      assert.equal((await admin.call('GET', '/api/accounts')).statusCode, 403);
      await repo.updateUser(accounts.admina!.id, { role: 'ADMIN_UNIT' });
    });
    await run('deactivation immediately revokes sessions and blocks login', async () => {
      const current = (await sa.call('GET', `/api/accounts/${accounts.studentb!.id}`)).json<{ account: Record<string, unknown> }>().account;
      const { id: _id, mustChangePassword: _must, ...input } = current;
      assert.equal((await sa.call('PUT', `/api/accounts/${accounts.studentb!.id}`, { ...input, active: false })).statusCode, 200);
      assert.equal((await otherStudent.call('GET', '/api/auth/me')).statusCode, 401);
      const c = client(); await c.init(); assert.equal((await c.call('POST', '/api/auth/login', { username: 'studentb', password })).statusCode, 401);
    });
    await run('reactivation works without restoring revoked sessions', async () => {
      const current = (await sa.call('GET', `/api/accounts/${accounts.studentb!.id}`)).json<{ account: Record<string, unknown> }>().account;
      const { id: _id, mustChangePassword: _must, ...input } = current;
      assert.equal((await sa.call('PUT', `/api/accounts/${accounts.studentb!.id}`, { ...input, active: true })).statusCode, 200);
      assert.equal((await otherStudent.call('GET', '/api/auth/me')).statusCode, 401);
      await otherStudent.login('studentb', password);
    });
    const resetPassword = `Reset-${randomBytes(20).toString('hex')}`;
    const changedPassword = `Changed-${randomBytes(20).toString('hex')}`;
    const resetClient = client();
    await run('authorized password reset revokes old sessions and requires password change', async () => {
      assert.equal((await admin.call('POST', `/api/accounts/${accounts.studenta!.id}/reset-password`, { temporaryPassword: resetPassword })).statusCode, 200);
      assert.equal((await student.call('GET', '/api/auth/me')).statusCode, 401);
      const state = await resetClient.login('studenta', resetPassword); assert.equal(state.user!.mustChangePassword, true);
      assert.equal((await resetClient.call('GET', `/api/units/${unitA.id}/me`)).statusCode, 403);
    });
    await run('password change verifies current password, rotates session and unlocks account', async () => {
      assert.equal((await resetClient.call('POST', '/api/auth/change-password', { currentPassword: password, newPassword: changedPassword })).statusCode, 400);
      const previous = resetClient.cookie;
      const res = await resetClient.call('POST', '/api/auth/change-password', { currentPassword: resetPassword, newPassword: changedPassword });
      assert.equal(res.statusCode, 200); assert.equal(sessionSchema.parse(res.json()).user!.mustChangePassword, false); assert.notEqual(resetClient.cookie, previous);
      assert.equal((await resetClient.call('GET', `/api/units/${unitA.id}/me`)).statusCode, 200);
      const stale = client(); stale.cookie = previous; assert.equal((await stale.call('GET', '/api/auth/me')).statusCode, 401);
    });
    await run('old password cannot log in after reset/change', async () => {
      const c = client(); await c.init(); assert.equal((await c.call('POST', '/api/auth/login', { username: 'studenta', password: resetPassword })).statusCode, 401);
    });
    await run('logout revokes the server session and clears the HttpOnly cookie', async () => {
      const before = resetClient.cookie;
      const res = await resetClient.call('POST', '/api/auth/logout', {}); assert.equal(res.statusCode, 204); assert.match(String(res.headers['set-cookie']), /Max-Age=0|Expires=Thu, 01 Jan 1970/i);
      const stale = client(); stale.cookie = before; assert.equal((await stale.call('GET', '/api/auth/me')).statusCode, 401);
    });
    await run('forged and expired sessions never authenticate', async () => {
      const forged = client(); forged.cookie = `kanzus_session=${randomBytes(32).toString('hex')}`; assert.equal((await forged.call('GET', '/api/auth/me')).statusCode, 401);
      const c = client(); await c.login('teacherb', password);
      await fixture.database.db.execute(sql`update auth_sessions set expires_at=now()-interval '1 second' where token_hash=${tokenHash(c.cookie.split('=')[1]!)}`);
      assert.equal((await c.call('GET', '/api/auth/me')).statusCode, 401);
    });
    await run('database-backed login limit persists across new client sessions', async () => {
      const name = `ratelimit-${randomBytes(4).toString('hex')}`; const c = client(); await c.init();
      for (let i = 0; i < 10; i++) assert.equal((await c.call('POST', '/api/auth/login', { username: name, password })).statusCode, 401);
      const another = client(); await another.init(); assert.equal((await another.call('POST', '/api/auth/login', { username: name, password })).statusCode, 429);
    });
    await run('passwords are hashed and API responses omit hashes and raw credentials', async () => {
      const row = (await repo.userById(accounts.studenta!.id))!; assert.match(row.passwordHash, /^scrypt\$131072\$8\$1\$/); assert.ok(!row.passwordHash.includes(changedPassword));
      const response = await sa.call('GET', '/api/accounts'); assert.ok(!response.body.includes('passwordHash')); assert.ok(!response.body.includes('scrypt$')); assert.ok(!response.body.includes(password));
    });
    await run('audit records login/logout/failure/reset/account changes and unit scope', async () => {
      const all = (await sa.call('GET', '/api/audit')).json<{ entries: Array<{ event: string; unitId: string | null }> }>().entries;
      for (const event of ['LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'PASSWORD_RESET', 'PASSWORD_CHANGED', 'ACCOUNT_CREATED', 'ACCOUNT_UPDATED', 'LOGIN_RATE_LIMITED']) assert.ok(all.some(row => row.event === event), event);
      const scoped = (await admin.call('GET', '/api/audit')).json<{ entries: Array<{ unitId: string }> }>().entries;
      assert.ok(scoped.length > 0); assert.ok(scoped.every(row => row.unitId === unitA.id));
    });
    await run('concurrent Super Admin demotions preserve at least one active administrator', async () => {
      const second = client(); await second.login('super2', password);
      const payload = (username: string) => ({ username, displayName: 'Changed administrator', role: 'TEACHER', active: true, memberships: [{ unitId: unitA.id, nis: null, assignments: [] }] });
      const results = await Promise.all([sa.call('PUT', `/api/accounts/${accounts.super2!.id}`, payload('super2')), second.call('PUT', `/api/accounts/${accounts.super!.id}`, payload('super'))]);
      assert.deepEqual(results.map(r => r.statusCode).sort(), [200, 403]);
      assert.equal((await repo.activeSuperAdmins()).length, 1);
    });
    await run('bootstrap rejects additional administrators while an active administrator exists', async () => {
      await assert.rejects(bootstrapAdmin(repo, { username: 'bootstrap-admin', displayName: 'Bootstrap administrator', password }), /Super Admin aktif sudah ada/);
    });
    await run('bootstrap hashes the operator password and creates an audited administrator only when none is active', async () => {
      // Fixture-only recovery scenario; never changes production accounts.
      for (const user of await repo.activeSuperAdmins()) await repo.updateUser(user.id, { active: false });
      const id = await bootstrapAdmin(repo, { username: 'bootstrap-admin', displayName: 'Bootstrap administrator', password });
      const user = (await repo.userById(id))!;
      assert.equal(user.role, 'SUPER_ADMIN'); assert.equal(user.mustChangePassword, false);
      assert.equal(await verifyPassword(password, user.passwordHash), true);
      assert.equal((await repo.activeSuperAdmins()).length, 1);
      assert.ok((await repo.logs(null)).some(entry => entry.event === 'BOOTSTRAP_ADMIN' && entry.actorId === id));
    });
    status = 'PASS';
  } catch (error) {
    status = error instanceof TestBlocked ? 'BLOCKED' : 'FAIL';
    throw new Error(`${status}: integration tidak selesai; detail sensitif disembunyikan.`);
  } finally {
    try { await cleanup.close(); } catch { status = 'FAIL'; throw new Error('FAIL: cleanup integration gagal.'); }
    finally { await artifacts.finish(status, checks, 32); }
  }
});
