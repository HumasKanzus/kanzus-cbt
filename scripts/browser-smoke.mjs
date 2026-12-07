import assert from 'node:assert/strict';

import { createTestDatabase } from '../apps/api/integration/test-database.ts';
import { Cleanup } from '../apps/api/integration/support/lifecycle.ts';
import { createArtifacts } from '../apps/api/integration/support/artifacts.ts';
import { TestBlocked } from '../apps/api/integration/support/database-safety.ts';
import { launchTestBrowser } from '../apps/api/integration/support/browser.ts';
import { startTestServers } from '../apps/api/integration/support/server.ts';
const artifacts = await createArtifacts('system-browser');
const cleanup = new Cleanup();
const report = [];
const check = name => { report.push(name); console.log(`PASS ${name}`); };
let status = 'FAIL'; let browserVersion = null;
try {
  const browser = await launchTestBrowser(); browserVersion = browser.version(); cleanup.add(() => browser.close());
  const fixture = await createTestDatabase({ parentRunId: artifacts.runId }); cleanup.add(() => fixture.close());
  const origin = await startTestServers(cleanup, fixture.connectionString);
  const databaseResponse = await fetch(`${origin}/api/ready`);
  const database = await databaseResponse.json();
  assert.equal(databaseResponse.status, 200);
  const databaseReady = database.database === 'connected';
  const page = await browser.newPage({ viewport: { width: 1440, height: 1080 } });
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push('pageerror'));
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

  await page.screenshot({ path: `${artifacts.directory}/desktop.png`, fullPage: true });
  const refreshed = page.waitForResponse(response => response.url() === `${origin}/api/ready`);
  await page.getByRole('button', { name: 'Periksa ulang' }).click();
  await refreshed;
  await page.getByRole('button', { name: 'Periksa ulang' }).waitFor();
  check('Refresh button performs a new readiness request');
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `No horizontal overflow at ${width}px`);
    await page.screenshot({ path: `${artifacts.directory}/width-${width}.png`, fullPage: true });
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
  status = 'PASS';
} catch (error) {
  status = error instanceof TestBlocked ? 'BLOCKED' : 'FAIL';
  console.error(`${status}: system browser tidak selesai; detail sensitif disembunyikan.`); process.exitCode = 1;
} finally {
  try { await cleanup.close(); } catch { status = 'FAIL'; process.exitCode = 1; console.error('FAIL: cleanup system browser gagal.'); }
  await artifacts.finish(status, report, 7, browserVersion);
}
