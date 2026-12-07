import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { HttpError } from '../../lib/http-error.js';

const N = 131072;
let running = 0;
const queue: Array<() => void> = [];
async function derive(password: string, salt: string): Promise<Buffer> {
  if (running >= 2) {
    if (queue.length >= 20) throw new HttpError(503, 'AUTH_BUSY', 'Layanan autentikasi sibuk. Coba lagi sebentar.');
    await new Promise<void>(resolve => queue.push(resolve));
  } else running++;
  try {
    return await new Promise<Buffer>((resolve, reject) => scrypt(password, salt, 64, { N, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }, (error, key) => error ? reject(error) : resolve(key)));
  } finally {
    const next = queue.shift();
    if (next) next(); else running--;
  }
}
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${N}$8$1$${salt}$${(await derive(password, salt)).toString('hex')}`;
}
export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split('$');
  const salt = parts[4]; const hash = parts[5];
  if (parts.length !== 6 || parts.slice(0, 4).join('$') !== `scrypt$${N}$8$1` || !salt || !/^[a-f0-9]{32}$/.test(salt) || !hash || !/^[a-f0-9]{128}$/.test(hash)) return false;
  return timingSafeEqual(await derive(password, salt), Buffer.from(hash, 'hex'));
}
let dummy: Promise<string> | undefined;
export function dummyPasswordHash(): Promise<string> { return dummy ??= hashPassword(randomBytes(32).toString('hex')); }
