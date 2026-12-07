import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { platform, release } from 'node:os';
import { join } from 'node:path';
import { sourceFingerprint, publicTestConfiguration, sameSource } from './fingerprint.js';
import { randomBytes } from 'node:crypto';
export async function createArtifacts(mode: string) {
  const sourceBefore = await sourceFingerprint();
  const configuration = publicTestConfiguration(mode);
  const runId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomBytes(8).toString('hex')}`;
  const root = fileURLToPath(new URL('../../../../', import.meta.url));
  const directory = join(root, '.cache', 'verification', runId);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  let commit = 'unknown';
  try { commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore','pipe','ignore'] }).trim(); } catch { /* metadata unavailable */ }
  let finished = false;
  return { runId, directory, async recordFixture(schema: string, target: { database: string; role: string; host: string; port: number }, parentRunId?: string) {
    await writeFile(`${directory}/ownership.json`, JSON.stringify({ runId, parentRunId, schema, target, timestamp: new Date().toISOString(), commit, os: `${platform()} ${release()}`, node: process.version, mode, browser: null }, null, 2), { flag: 'wx', mode: 0o600 });
  }, async finish(status: 'PASS' | 'FAIL' | 'BLOCKED', checks: string[], expected: number, browser: string | null = null) {
    if (finished) return; finished = true;
    const sourceAfter = await sourceFingerprint();
    const sourceStable = sameSource(sourceBefore,sourceAfter);
    if (!sourceStable) status = 'FAIL';
    await writeFile(`${directory}/report.json`, JSON.stringify({ runId, timestamp: new Date().toISOString(), commit,
      os: `${platform()} ${release()}`, node: process.version, browser: browser ? { engine: 'chromium', channel: process.env.BROWSER_CHANNEL || 'chromium', executableOverride: !!process.env.BROWSER_EXECUTABLE_PATH, version: browser } : null, mode, status,
      sourceBefore, sourceAfter, sourceStable, configuration,
      counts: { PASS: checks.length, FAIL: status === 'FAIL' ? 1 : 0, BLOCKED: status === 'BLOCKED' ? 1 : 0,
        NOT_RUN: Math.max(0, expected - checks.length - (status === 'PASS' ? 0 : 1)) }, checks }, null, 2), { flag: 'wx', mode: 0o600 });
    if (!sourceStable) throw new Error('FAIL: source berubah selama testing; hasil bukan bukti snapshot final.');
  } };
}
