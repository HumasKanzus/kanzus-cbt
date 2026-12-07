import { spawn, execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir, readdir, copyFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { sourceFingerprint, sameSource, sha256, repositoryRoot, publicTestConfiguration } from '../apps/api/integration/support/fingerprint.js';
import { randomBytes } from 'node:crypto';

const npm = process.env.npm_execpath;
if (!npm) throw new Error('Jalankan melalui npm run verify:phase17b.');
const before = await sourceFingerprint();
const runId = `${new Date().toISOString().replace(/[:.]/g,'-')}-${randomBytes(8).toString('hex')}`;
const directory = resolve(process.env.VERIFICATION_EVIDENCE_DIR || join(repositoryRoot,'.cache','evidence'),runId);
await mkdir(directory,{recursive:true,mode:0o700});
const results: Array<{suite:string;status:string;exitCode:number|null;tests?:number;pass?:number;fail?:number;checks?:number}> = [];
const start = Date.now();
const suites = [ ['unit','test'],['typecheck','typecheck'],['build','build'],['isolation','test:isolation-db'],['integration','test:integration'],['auth-production','test:auth-browser'],['auth-development','test:auth-browser'],['system-browser','test:browser'] ];
for (const [suite,script] of suites) {
  const env = {...process.env,PHASE1_BROWSER_MODE:suite==='auth-development'?'development':'production'};
  const child=spawn(process.execPath,[npm,'run',script!],{cwd:repositoryRoot,env,stdio:['ignore','pipe','pipe'],windowsHide:true});
  let output=''; child.stdout.on('data',b=>{output+=b.toString();});child.stderr.on('data',b=>{output+=b.toString();});
  const exitCode=await new Promise<number|null>(resolveExit=>{child.once('error',()=>resolveExit(null));child.once('close',code=>resolveExit(code));});
  const status=exitCode===0?'PASS':output.includes('BLOCKED:')?'BLOCKED':'FAIL';
  const result:typeof results[number]={suite:suite!,status,exitCode};
  for(const key of ['tests','pass','fail'] as const){const match=output.match(new RegExp(`ℹ ${key} (\\d+)`));if(match)result[key]=Number(match[1]);}
  if(suite!.includes('auth-')||suite==='system-browser')result.checks=output.split('\n').filter(l=>l.startsWith('PASS ')).length;
  results.push(result); console.log(`${suite}: ${status}`);
}
const after=await sourceFingerprint();
const stable=sameSource(before,after);
// Copy only explicitly structured report.json files from this run window. No URLs, raw logs or images.
const reports=[];
const evidenceErrors:string[]=[];
try { execFileSync('git',['diff','--check'],{cwd:repositoryRoot,stdio:'ignore'}); results.push({suite:'git-diff-check',status:'PASS',exitCode:0}); }
catch { results.push({suite:'git-diff-check',status:'FAIL',exitCode:1}); }
for(const entry of await readdir(join(repositoryRoot,'.cache','verification'),{withFileTypes:true})){
  if(!entry.isDirectory())continue;
  const path=join(repositoryRoot,'.cache','verification',entry.name,'report.json');
  try {
    const bytes=await readFile(path);const report=JSON.parse(bytes.toString());
    if(Date.parse(report.timestamp)<start)continue;
    if(!report.sourceStable||report.sourceBefore?.aggregate!==before.aggregate){evidenceErrors.push('Report source mismatch');continue;}
    reports.push({runId:report.runId,mode:report.mode,status:report.status,sha256:sha256(bytes)});
    await copyFile(path,join(directory,`${entry.name}.json`));
  } catch(error) { if((error as NodeJS.ErrnoException).code!=='ENOENT') evidenceErrors.push('Evidence report unreadable'); }
}
const summary={runId,timestamp:new Date().toISOString(),status:stable&&evidenceErrors.length===0&&results.every(r=>r.status==='PASS')?'PASS':'FAIL',
  sourceBefore:before,sourceAfter:after,sourceStable:stable,evidenceErrors,configuration:publicTestConfiguration('final-regression'),results,reports,
  windows:'NOT RUN',edge:'NOT RUN',limits:['Endpoint identity is not cryptographic cluster identity','SIGKILL recovery remains manual'],
  expectedFailures:['R1 rejects changed physical identities before application SQL','R2 retains initialization and cleanup failures','Fault-injected fixture reports may be FAIL while isolation suite passes','artifact-safety BLOCKED is a synthetic report test'],
  resolution:{R1:'physical connect barrier and testing child preload',R2:'allSettled acquisition and cleanup',R3:'pre/post source manifest fingerprint'}};
await writeFile(join(directory,'summary.json'),JSON.stringify(summary,null,2),{flag:'wx',mode:0o600});
await writeFile(join(directory,'SHA256SUMS'),[...reports.map(r=>`${r.sha256}  ${r.runId}.json`),`${sha256(JSON.stringify(summary,null,2))}  summary.json`].join('\n')+'\n',{flag:'wx',mode:0o600});
console.log(`Evidence: ${directory}`);
if(summary.status!=='PASS')process.exitCode=1;
