import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

// Run after npm run build. This test owns a separate production server.
const port = process.env.BROWSER_TEST_PORT || '3101';
const host = process.env.BROWSER_TEST_HOST || '127.0.0.1';
const origin = process.env.BROWSER_TEST_ORIGIN || `http://127.0.0.1:${port}`;
try {
  await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(500) });
  throw new Error(`Port ${port} sudah digunakan. Pilih BROWSER_TEST_PORT lain.`);
} catch (error) {
  if (error instanceof Error && error.message.includes('sudah digunakan')) throw error;
}
const server = spawn(process.execPath, ['--env-file=.env', 'apps/api/dist/server.js'], {
  env: { ...process.env, NODE_ENV: 'production', HOST: host, PORT: port, LOG_LEVEL: 'silent' },
  stdio: 'pipe', windowsHide: true,
});
let browser;
const report = [];
const check = (name) => { report.push(name); console.log(`PASS ${name}`); };
try {
  let started = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error('Production server gagal dimulai. Jalankan build dan periksa .env.');
    try { if ((await fetch(`${origin}/api/health`)).ok) { started = true; break; } } catch { /* wait for startup */ }
    await delay(100);
  }
  assert.ok(started, 'Production server harus mulai dalam 10 detik');
  const databaseResponse = await fetch(`${origin}/api/ready`);
  const database = await databaseResponse.json();
  assert.ok([200, 503].includes(databaseResponse.status));
  const databaseReady = database.database === 'connected';
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1080 } });
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => requests.push(request.url()));
  const healthResponse = page.waitForResponse(response => response.url() === `${origin}/api/health`);
  await page.goto(origin);
  await page.getByRole('button', { name: 'Periksa ulang' }).waitFor();
  assert.equal((await healthResponse).status(), 200);
  const rows = page.locator('.service-row');
  assert.equal((await rows.nth(0).locator('.status-badge').innerText()).trim(), 'Terhubung');
  assert.equal((await rows.nth(1).locator('.status-badge').innerText()).trim(), databaseReady ? 'Terhubung' : 'Belum terhubung');
  assert.ok(requests.every(url => new URL(url).origin === origin), 'Browser assets and API must use the same origin without HTTPS upgrades or client localhost URLs');
  check('Production web renders and consumes real API/readiness responses');
  await mkdir('.cache/browser', { recursive: true });
  await page.screenshot({ path: '.cache/browser/desktop.png', fullPage: true });
  const refreshed = page.waitForResponse(response => response.url() === `${origin}/api/ready`);
  await page.getByRole('button', { name: 'Periksa ulang' }).click();
  await refreshed;
  await page.getByRole('button', { name: 'Periksa ulang' }).waitFor();
  check('Refresh button performs a new readiness request');
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `No horizontal overflow at ${width}px`);
    await page.screenshot({ path: `.cache/browser/width-${width}.png`, fullPage: true });
  }
  check('Mobile 390px and tablet 768px layouts have no horizontal overflow');
  await page.route('**/api/**', route => route.abort());
  await page.reload();
  await page.getByRole('button', { name: 'Periksa ulang' }).waitFor();
  assert.equal(await page.locator('.status-badge.unavailable').count(), 2);
  check('Network outage is shown truthfully without a stuck loading state');
  await page.unroute('**/api/**');
  await page.getByRole('button', { name: 'Periksa ulang' }).click();
  await page.getByRole('button', { name: 'Periksa ulang' }).waitFor();
  assert.equal((await rows.nth(0).locator('.status-badge').innerText()).trim(), 'Terhubung');
  check('Retry recovers after API network access returns');
  await page.route('**/api/ready', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"unexpected":true}' }));
  await page.getByRole('button', { name: 'Periksa ulang' }).click();
  await page.getByRole('button', { name: 'Periksa ulang' }).waitFor();
  assert.equal((await rows.nth(1).locator('.status-badge').innerText()).trim(), 'Belum terhubung');
  check('Malformed API contract never produces a connected database indicator');
  assert.deepEqual(errors, []);
  check('No uncaught browser JavaScript errors');
  await writeFile('.cache/browser/report.json', JSON.stringify({ timestamp: new Date().toISOString(), browser: await browser.version(), database: database.database, testOrigin: origin, executedOn: 'server computer, not a second LAN device', requests, checks: report }, null, 2));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
