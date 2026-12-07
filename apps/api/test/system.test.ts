import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { envSchema } from '../src/config/env.js';
import { healthSchema, readinessSchema, apiErrorSchema } from '@kanzus/shared';

const env = envSchema.parse({ NODE_ENV: 'test', DATABASE_URL: 'postgresql://test:test@127.0.0.1/test' });
test('liveness stays available and matches the shared contract', async t => {
  const app = await buildApp(env, async () => { throw new Error('offline'); });
  t.after(() => app.close());
  const res = await app.inject('/api/health');
  assert.equal(res.statusCode, 200);
  assert.equal(healthSchema.parse(res.json()).status, 'ok');
  assert.equal(res.headers['cache-control'], 'no-store');
});
test('readiness reports connected database only after a successful probe', async t => {
  let probes = 0;
  const app = await buildApp(env, async () => { probes++; });
  t.after(() => app.close());
  const res = await app.inject('/api/ready');
  assert.equal(res.statusCode, 200);
  assert.equal(readinessSchema.parse(res.json()).database, 'connected');
  assert.equal(probes, 1);
});
test('database failures produce 503 without exposing credentials', async t => {
  const app = await buildApp(env, async () => { throw new Error('postgresql://user:secret@private/db'); });
  t.after(() => app.close());
  const res = await app.inject('/api/ready');
  assert.equal(res.statusCode, 503);
  assert.equal(readinessSchema.parse(res.json()).status, 'not_ready');
  assert.ok(!res.body.includes('secret'));
});
test('unknown query input is rejected consistently', async t => {
  const app = await buildApp(env, async () => {});
  t.after(() => app.close());
  const res = await app.inject('/api/health?unexpected=true');
  assert.equal(res.statusCode, 400);
  assert.equal(apiErrorSchema.parse(res.json()).error.code, 'VALIDATION_ERROR');
});
test('CORS only allows explicit browser origins', async t => {
  const app = await buildApp(env, async () => {});
  t.after(() => app.close());
  const allowed = await app.inject({ url: '/api/health', headers: { origin: 'http://localhost:5173' } });
  assert.equal(allowed.headers['access-control-allow-origin'], 'http://localhost:5173');
  const denied = await app.inject({ url: '/api/health', headers: { origin: 'https://untrusted.example' } });
  assert.equal(denied.headers['access-control-allow-origin'], undefined);
});
test('unknown API routes return JSON 404 and security headers', async t => {
  const app = await buildApp(env, async () => {});
  t.after(() => app.close());
  const res = await app.inject('/api/missing');
  assert.equal(res.statusCode, 404);
  assert.equal(apiErrorSchema.parse(res.json()).error.code, 'NOT_FOUND');
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
});
test('central handler sanitizes unexpected errors', async t => {
  const app = await buildApp(env, async () => {});
  app.get('/test-error', () => { throw new Error('private-secret'); });
  t.after(() => app.close());
  const res = await app.inject('/test-error');
  assert.equal(res.statusCode, 500);
  assert.equal(apiErrorSchema.parse(res.json()).error.code, 'INTERNAL_ERROR');
  assert.ok(!res.body.includes('private-secret'));
});
test('environment rejects malformed connection strings, origins and ports', () => {
  assert.equal(envSchema.safeParse({ DATABASE_URL: 'https://example.com' }).success, false);
  assert.equal(envSchema.safeParse({ DATABASE_URL: env.DATABASE_URL, PORT: 99999 }).success, false);
  assert.equal(envSchema.safeParse({ DATABASE_URL: env.DATABASE_URL, CORS_ORIGINS: '*' }).success, false);
});

test('HTTP LAN headers require explicit opt-in; HTTPS headers stay enabled by default', async t => {
  const secure = await buildApp(env, async () => {});
  const httpLan = await buildApp({ ...env, HTTP_LAN_MODE: true }, async () => {});
  t.after(async () => { await secure.close(); await httpLan.close(); });
  const normal = await secure.inject('/api/health');
  assert.ok(String(normal.headers['content-security-policy']).includes('upgrade-insecure-requests'));
  assert.ok(normal.headers['strict-transport-security']);
  const explicitLan = await httpLan.inject('/api/health');
  assert.ok(explicitLan.headers['content-security-policy']);
  assert.ok(!String(explicitLan.headers['content-security-policy']).includes('upgrade-insecure-requests'));
  assert.equal(explicitLan.headers['strict-transport-security'], undefined);
  assert.equal(explicitLan.headers['x-content-type-options'], 'nosniff');
});
