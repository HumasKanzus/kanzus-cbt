import { Client, Pool, type PoolConfig } from 'pg';
import { verifyDatabase, TestBlocked, type readTestConfig } from './database-safety.js';
export type GuardConfig = ReturnType<typeof readTestConfig>;

// The pool's connect callback resolves ONLY after verification on this physical client.
// No asynchronous pool event listener is used. Failed connections are closed before rejection.
export async function connectionGate(connect: () => Promise<void>, verify: () => Promise<void>, close: () => Promise<unknown>) {
  try { await connect(); await verify(); }
  catch { await close().catch(() => {}); throw new TestBlocked('Koneksi fisik testing ditolak sebelum query aplikasi.'); }
}
export function guardedConnect(original: Client['connect'], config: GuardConfig): Client['connect'] {
  return function (this: Client, callback?: (error?: Error) => void) {
    const pending = connectionGate(
      async () => { await (original as () => Promise<unknown>).call(this); },
      () => verifyDatabase(this, config),
      () => this.end(),
    );
    if (callback) { void pending.then(() => callback(), error => callback(error)); return; }
    return pending;
  } as Client['connect'];
}
export function createTestPool(config: GuardConfig, options: PoolConfig = {}) {
  class VerifiedClient extends Client {}
  VerifiedClient.prototype.connect = guardedConnect(Client.prototype.connect, config);
  return new Pool({ ...options, connectionString: options.connectionString || config.connectionString, Client: VerifiedClient } as PoolConfig);
}
export function installChildConnectionGuard(config: GuardConfig) {
  // Testing child only; executed by --import before app/server and all physical pg connects.
  Client.prototype.connect = guardedConnect(Client.prototype.connect, config);
}
