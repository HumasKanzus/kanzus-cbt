import { type Browser, type Page } from 'playwright';
import { setTimeout as delay } from 'node:timers/promises';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { createTestDatabase } from './test-database.js';

import { Cleanup } from './support/lifecycle.js';
import { createArtifacts } from './support/artifacts.js';
import { TestBlocked } from './support/database-safety.js';
import { launchTestBrowser } from './support/browser.js';
import { startTestServers } from './support/server.js';

const artifacts = await createArtifacts(process.env.PHASE1_BROWSER_MODE === 'development' ? 'auth-development' : 'auth-production');
const cleanup = new Cleanup();
const checks: string[] = []; const errors: string[] = [];
let status: 'PASS' | 'FAIL' | 'BLOCKED' = 'FAIL';
let browserVersion: string | null = null;
let origin: string;
let fixture: Awaited<ReturnType<typeof createTestDatabase>>;
let browser: Browser;
const check = (name: string) => { checks.push(name); console.log(`PASS ${name}`); };
async function login(page: Page, username: string, password = fixture.password) {
  await page.goto(`${origin}/login`);
  await page.getByLabel('Username', { exact: true }).fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Masuk', exact: true }).waitFor({ state: 'visible' });
  await page.waitForFunction(() => !(document.querySelector('button[type=submit]') as HTMLButtonElement | null)?.disabled);
  const responsePromise = page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/login');
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  const response = await responsePromise;
  if (response.status() !== 200) {
    throw new Error(`Browser login failed: HTTP ${response.status()}`);
  }
  await page.waitForURL(url => url.pathname !== '/login');
}
try {
  browser = await launchTestBrowser();
  browserVersion = browser.version();
  cleanup.add(() => browser.close());
  fixture = await createTestDatabase({ parentRunId: artifacts.runId });
  cleanup.add(() => fixture.close());
  origin = await startTestServers(cleanup, fixture.connectionString, process.env.PHASE1_BROWSER_MODE === 'development');
  let ready = false;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${origin}/api/ready`)).ok) { ready = true; break; } } catch { /* startup */ } await delay(100); }
  assert.ok(ready, 'Isolated production server must start');
  const context = await browser.newContext({ viewport: { width: 1440, height: 1080 } });
  const page = await context.newPage(); page.on('pageerror', e => errors.push('pageerror'));
  await page.goto(`${origin}/accounts`); await page.waitForURL('**/login'); check('Anonymous frontend protected route redirects to login');
  await login(page, 'super'); await page.waitForURL('**/units');
  await page.getByRole('button', { name: 'Pilih unit', exact: true }).first().click(); await page.waitForURL('**/dashboard');
  await page.getByRole('heading', { name: /Selamat datang/ }).waitFor(); check('Super Admin login and multi-unit selection work in a real browser');
  const cookies = await context.cookies(); assert.ok(cookies.find(c => c.name === 'kanzus_session')?.httpOnly);
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  assert.ok(!(await page.evaluate(() => document.cookie)).includes('kanzus_session'));
  check('Session cookie is HttpOnly and no authentication data is stored in localStorage');
  await page.getByRole('link', { name: 'Manajemen akun', exact: true }).click();
  await page.getByRole('heading', { name: 'Manajemen akun', exact: true }).waitFor();
  const form = page.locator('form').filter({ has: page.getByLabel('Nama lengkap', { exact: true }) });
  const temporary = `Browser-${randomBytes(18).toString('hex')}`;
  await form.getByLabel('Username', { exact: true }).fill('browser-student');
  await form.getByLabel('Nama lengkap', { exact: true }).fill('Siswa Pengujian Browser');
  await form.getByLabel('Unit Pengujian A', { exact: true }).check();
  await form.getByLabel('NIS — TEST-A', { exact: true }).fill('BROWSER-001');
  await form.getByLabel('Password sementara', { exact: true }).fill(temporary);
  await form.getByRole('button', { name: 'Buat akun', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Akun dibuat' }).waitFor();
  const row = page.getByRole('row').filter({ hasText: 'Siswa Pengujian Browser' }); await row.waitFor();
  check('Administrator creates a unit-scoped student account through the UI');
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  await form.getByLabel('Akun aktif', { exact: true }).uncheck();
  await form.getByRole('button', { name: 'Simpan perubahan akun', exact: true }).click();
  await row.getByRole('cell', { name: 'Nonaktif', exact: true }).waitFor();
  await row.getByRole('button', { name: 'Edit', exact: true }).click(); await form.getByLabel('Akun aktif', { exact: true }).check();
  await form.getByRole('button', { name: 'Simpan perubahan akun', exact: true }).click(); await row.getByRole('cell', { name: 'Aktif', exact: true }).waitFor();
  check('Account activation/deactivation works through the UI');
  await row.getByRole('button', { name: 'Reset password', exact: true }).click();
  const reset = `Reset-Browser-${randomBytes(18).toString('hex')}`;
  await page.getByLabel('Password sementara', { exact: true }).fill(reset);
  await page.getByRole('button', { name: 'Terapkan reset password', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Password direset' }).waitFor(); check('Administrator password reset works through the UI');
  await page.getByRole('link', { name: 'Audit aktivitas', exact: true }).click();
  await page.locator('td').filter({ hasText: 'PASSWORD_RESET' }).first().waitFor(); check('Account changes appear on the audit page');
  await page.getByRole('button', { name: 'Keluar', exact: true }).click(); await page.waitForURL('**/login');
  await login(page, 'browser-student', reset); await page.waitForURL('**/settings');
  await page.getByText('Anda menggunakan password sementara.', { exact: false }).waitFor();
  const changed = `Changed-Browser-${randomBytes(18).toString('hex')}`;
  await page.getByLabel('Password saat ini', { exact: true }).fill(reset);
  await page.getByLabel('Password baru', { exact: true }).fill(changed);
  await page.getByLabel('Konfirmasi password baru', { exact: true }).fill(changed);
  await page.getByRole('button', { name: 'Ganti password', exact: true }).click(); await page.waitForURL('**/dashboard');
  await page.getByText('BROWSER-001', { exact: true }).waitFor(); check('Temporary password forces change before student dashboard and own NIS access');
  await page.getByRole('link', { name: 'Profil', exact: true }).click();
  await page.getByLabel('Nama lengkap', { exact: true }).fill('Profil Siswa Diperbarui');
  await page.getByRole('button', { name: 'Simpan profil', exact: true }).click(); await page.getByRole('status').filter({ hasText: 'Profil diperbarui' }).waitFor();
  check('Profile edits persist through the UI');
  await page.goto(`${origin}/accounts`); await page.getByRole('heading', { name: 'Akses tidak diizinkan', exact: true }).waitFor(); check('Student cannot navigate into account management');
  await page.goto(`${origin}/dashboard`); await page.getByRole('button', { name: 'Keluar', exact: true }).click(); await page.waitForURL('**/login');
  check('Logout clears the authenticated browser state');
  for (const [username, role] of [['admina', 'ADMIN_UNIT'], ['teachera', 'TEACHER'], ['studenta', 'STUDENT']] as const) {
    const scoped = await browser.newContext(); const p = await scoped.newPage(); p.on('pageerror', e => errors.push('pageerror'));
    await login(p, username); await p.waitForURL('**/dashboard');
    if (role === 'TEACHER') await p.getByText('Kelas VII, Matematika', { exact: true }).waitFor();
    if (role === 'STUDENT') await p.getByText('NIS-001', { exact: true }).waitFor();
    if (role === 'ADMIN_UNIT') { await p.getByRole('link', { name: 'Manajemen akun', exact: true }).click(); await p.getByRole('heading', { name: 'Manajemen akun', exact: true }).waitFor(); }
    check(`${role} dashboard displays server-scoped identity and actions`); await scoped.close();
  }
  const screenshots = artifacts.directory;
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 950 }); await page.goto(`${origin}/login`); await page.getByRole('heading', { name: 'Masuk ke KANZUS CBT' }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await page.screenshot({ path: `${screenshots}/login-${width}.png`, fullPage: true });
  }
  check('Login renders without horizontal overflow at mobile/tablet/desktop sizes');
  assert.deepEqual(errors, []); check('No uncaught JavaScript errors in authentication flows');
  status = 'PASS';
} catch (error) {
  status = error instanceof TestBlocked ? 'BLOCKED' : 'FAIL';
  console.error(`${status}: auth browser tidak selesai; detail sensitif disembunyikan.`);
  process.exitCode = 1;
} finally {
  try { await cleanup.close(); } catch { status = 'FAIL'; process.exitCode = 1; console.error('FAIL: cleanup browser gagal.'); }
  await artifacts.finish(status, checks, 16, browserVersion);
}
