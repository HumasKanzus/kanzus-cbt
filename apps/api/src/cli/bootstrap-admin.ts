import { createInterface } from 'node:readline/promises';
import { emitKeypressEvents } from 'node:readline';
import { passwordSchema, profileSchema, usernameSchema } from '@kanzus/shared';
import { readEnvironment } from '../config/env.js';
import { createDatabase } from '../db/client.js';
import { AuthRepository } from '../modules/auth/auth.repository.js';
import { bootstrapAdmin } from '../modules/auth/bootstrap.service.js';

async function secret(prompt: string): Promise<string> {
  process.stdout.write(prompt);
  emitKeypressEvents(process.stdin);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  return new Promise<string>((resolve, reject) => {
    let value = '';
    const cleanup = () => { process.stdin.off('keypress', onKey); process.stdin.setRawMode(false); process.stdin.pause(); process.stdout.write('\n'); };
    const onKey = (text: string | undefined, key: { name?: string; ctrl?: boolean }) => {
      if (key.ctrl && key.name === 'c') { cleanup(); reject(new Error('Dibatalkan.')); }
      else if (key.name === 'return' || key.name === 'enter') { cleanup(); resolve(value); }
      else if (key.name === 'backspace') { if (value.length) { value = value.slice(0, -1); process.stdout.write('\b \b'); } }
      else if (text && !key.ctrl && !/[\x00-\x1f\x7f]/.test(text)) { value += text; process.stdout.write('*'.repeat([...text].length)); }
    };
    process.stdin.on('keypress', onKey);
  });
}
async function main() {
  if (!process.stdin.isTTY) throw new Error('Gunakan terminal interaktif. Password tidak boleh diberikan melalui argumen atau environment.');
  const database = createDatabase(readEnvironment().DATABASE_URL);
  try {
    const repo = new AuthRepository(database.db);
    if ((await repo.activeSuperAdmins()).length) throw new Error('Super Admin aktif sudah ada. Gunakan manajemen akun aplikasi.');
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    const username = usernameSchema.parse(await prompt.question('Username Super Admin: '));
    const displayName = profileSchema.shape.displayName.parse(await prompt.question('Nama: '));
    prompt.close();
    const password = passwordSchema.parse(await secret('Password (minimal 15 karakter): '));
    if (password !== await secret('Ulangi password: ')) throw new Error('Konfirmasi password tidak cocok.');
    await bootstrapAdmin(repo, { username, displayName, password });
    console.log('Super Admin dibuat. Login melalui halaman /login. Password tidak dicatat.');
  } finally { await database.close(); }
}
main().catch(() => { console.error('Bootstrap gagal. Periksa input (username/nama/password), konfirmasi password, database, dan keberadaan Super Admin. Tidak ada kredensial yang dicetak.'); process.exitCode = 1; });
