import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { TestBlocked } from './database-safety.js';
import { readTestConfig } from './database-safety.js';
import type { Cleanup } from './lifecycle.js';
const root = fileURLToPath(new URL('../../../../', import.meta.url));
async function freePort() {
  const server = createServer(); server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new TestBlocked('Port testing tidak tersedia.');
  const port = address.port;
  await new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
  if ([31460, 50002].includes(port)) return freePort();
  return port;
}
async function stop(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  child.kill('SIGTERM');
  const stopped = await Promise.race([once(child, 'exit').then(() => true), delay(3000).then(() => false)]);
  if (!stopped) { child.kill('SIGKILL'); await Promise.race([once(child, 'exit'), delay(3000)]); }
  if (child.exitCode === null && child.signalCode === null) throw new Error('Test server cleanup failed');
}
export async function startTestServers(cleanup: Cleanup, connectionString: string, development = false, bindHost: '127.0.0.1' | '0.0.0.0' = '127.0.0.1') {
  const apiPort = await freePort();
  const webPort = development ? await freePort() : apiPort;
  if (development && webPort === apiPort) throw new TestBlocked('Konflik alokasi port testing.');
  const nonce = crypto.randomUUID();
  async function start(args: string[], env: NodeJS.ProcessEnv, cwd: string) {
    const child = spawn(process.execPath, args, { cwd, env, stdio: 'ignore', windowsHide: true });
    cleanup.add(() => stop(child));
    child.on('error', () => {});
    await Promise.race([once(child, 'spawn'), once(child, 'error').then(() => { throw new TestBlocked('Proses testing gagal dimulai.'); })]);
    return child;
  }
  // Preload binds readiness to this child, preventing a bind race from testing another server.
  const preload = new URL('./server-identity.mjs', import.meta.url).href;
  const config = readTestConfig();
  const guardPreload = new URL('./database-preload.ts', import.meta.url).href;
  const api = await start(['--import', 'tsx/esm', '--import', guardPreload, '--import', preload, fileURLToPath(new URL('../../dist/server.js', import.meta.url))], {
    ...process.env, TEST_APPLICATION_IDENTITY: JSON.stringify({database: config.applicationDatabase, role: config.applicationRole}), DATABASE_URL: connectionString, NODE_ENV: development ? 'development' : 'production', HOST: bindHost, PORT: String(apiPort),
    LOG_LEVEL: 'silent', HTTP_LAN_MODE: 'true', SESSION_COOKIE_SECURE: 'false', TEST_SERVER_NONCE: nonce,
  }, root);
  const apiOrigin = `http://127.0.0.1:${apiPort}`;
  for (let i = 0; i < 100; i++) {
    if (api.exitCode !== null || api.signalCode !== null) throw new TestBlocked('Server testing gagal bind/start.');
    try {
      const response = await fetch(`${apiOrigin}/api/health`, { signal: AbortSignal.timeout(500) });
      if (response.headers.get('x-test-server') === nonce && response.ok) break;
    } catch { /* wait */ }
    if (i === 99) throw new TestBlocked('Identitas server testing tidak terkonfirmasi.');
    await delay(100);
  }
  if (development) {
    const vite = await start(['--import', 'tsx/esm', '--import', guardPreload, fileURLToPath(new URL('../../../../node_modules/vite/bin/vite.js', import.meta.url)), '--host', '127.0.0.1', '--port', String(webPort), '--strictPort'],
      { ...process.env, DATABASE_URL: connectionString, TEST_APPLICATION_IDENTITY: JSON.stringify({database: config.applicationDatabase, role: config.applicationRole}), API_PROXY_TARGET: apiOrigin }, fileURLToPath(new URL('../../../web/', import.meta.url)));
    for (let i = 0; i < 100; i++) {
      if (vite.exitCode !== null) throw new TestBlocked('Vite testing gagal start.');
      try { const r = await fetch(`http://127.0.0.1:${webPort}/api/health`, { signal: AbortSignal.timeout(500) }); if (r.ok && r.headers.get('x-test-server') === nonce) break; } catch { /* wait */ }
      if (i === 99) throw new TestBlocked('Proxy testing tidak terkonfirmasi.'); await delay(100);
    }
  }
  return `http://127.0.0.1:${webPort}`;
}
