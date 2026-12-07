import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
export const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url));
export const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
export function relevantSource(path: string) {
  const name = posix.basename(path);
  if (path.split('/').some(p => ['node_modules','dist','.cache','.git','storage','attachments'].includes(p))) return false;
  if (/env/i.test(name) && !['env.ts','testing.env.example','.env.example'].includes(name)) return false;
  if (/secret|credential|cookie|token|trace|screenshot/i.test(name)) return false;
  if (['package.json','package-lock.json','tsconfig.base.json','README.md','.gitignore','testing.env.example','.env.example'].includes(path)) return true;
  return /^(apps|packages|scripts|docs)\//.test(path) && !path.startsWith('docs/verification/') && /\.(ts|tsx|js|mjs|json|sql|css|html|md|ps1)$/.test(path);
}
function git(root: string, args: string[]) { return execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}); }
export async function sourceFingerprint(root = repositoryRoot, inspect: (args: string[]) => string = args => git(root,args)) {
  const tracked = inspect(['ls-files','-z']).split('\0').filter(Boolean);
  const untracked = inspect(['ls-files','--others','--exclude-standard','-z']).split('\0').filter(Boolean);
  const paths = [...new Set([...tracked,...untracked])].filter(relevantSource).sort();
  const manifest: Array<{path:string;sha256:string}> = [];
  const deleted: string[] = [];
  for (const path of paths) {
    try { manifest.push({path,sha256:sha256(await readFile(join(root,path)))}); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') deleted.push(path); else throw new Error('Source fingerprint tidak dapat dibaca.'); }
  }
  const changedTracked = inspect(['diff','--name-only','HEAD','-z']).split('\0').filter(p=>p && relevantSource(p)).sort();
  const relevantUntracked = untracked.filter(relevantSource).sort();
  return { baselineCommit:inspect(['rev-parse','HEAD']).trim(),branch:inspect(['branch','--show-current']).trim(),
    dirty:!!inspect(['status','--porcelain=v1','--untracked-files=all']).trim(),manifest,changedTracked,untracked:relevantUntracked,deleted,
    aggregate:sha256(JSON.stringify({manifest,deleted})) };
}
export function publicTestConfiguration(mode: string) {
  // Hash only selected nonsecret configuration, never raw process environment or connection URLs.
  const identity = {mode,targets: process.env.TEST_DATABASE_ALLOWED_TARGETS || null, browser:process.env.BROWSER_CHANNEL || 'chromium',
    executablePathHash:process.env.BROWSER_EXECUTABLE_PATH ? sha256(process.env.BROWSER_EXECUTABLE_PATH) : null};
  return {mode,browser:identity.browser,executableOverride:!!process.env.BROWSER_EXECUTABLE_PATH,sha256:sha256(JSON.stringify(identity))};
}

export function sameSource(before: Awaited<ReturnType<typeof sourceFingerprint>>, after: Awaited<ReturnType<typeof sourceFingerprint>>) {
  return before.aggregate === after.aggregate && before.baselineCommit === after.baselineCommit;
}
