import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Pool, Client } from 'pg';
import { connectionGate, guardedConnect } from '../integration/support/verified-pool.js';
import { readTestConfig, type DatabaseIdentity } from '../integration/support/database-safety.js';
import { acquireFixtures, AcquisitionFailure, closeFixtures } from '../integration/support/lifecycle.js';
import { sourceFingerprint, relevantSource, sameSource } from '../integration/support/fingerprint.js';
import { mkdtemp, writeFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { basename, dirname, resolve } from 'node:path';
import childProcess, { spawn, type SpawnOptions, type ChildProcess } from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFile, copyFile } from 'node:fs/promises';
import { once } from 'node:events';
import { startTestServers } from '../integration/support/server.js';
import { Cleanup } from '../integration/support/lifecycle.js';
const target={host:'localhost',port:5432,database:'kanzus_cbt_test',role:'kanzus_test',serverAddress:'127.0.0.1',serverPort:5432};
const config=readTestConfig({DATABASE_URL:'postgresql://app@localhost/kanzus_cbt',TEST_DATABASE_URL:'postgresql://kanzus_test@localhost/kanzus_cbt_test',TEST_DATABASE_ALLOWED_TARGETS:JSON.stringify([target])});
const good:DatabaseIdentity={database:target.database,role:target.role,session_role:target.role,address:target.serverAddress,port:target.serverPort,dangerous:false,can_create:true,public_create:false,other_access:false};
// Real pg Pool with fake physical clients: tests the actual connect callback barrier/replacement path.
class Physical extends EventEmitter {
  static identities:DatabaseIdentity[]=[]; static queries:string[]=[]; static closed=0;
  identity=Physical.identities.shift()!; connection={stream:new EventEmitter()}; _queryable=true; _ending=false;
  constructor(_options:unknown){super();}
  connect(callback?: (error?:Error)=>void):Promise<void>|void {if(callback){callback();return;}return Promise.resolve();}
  query(sql:string){Physical.queries.push(sql);return Promise.resolve({rows:sql.startsWith('SELECT current_database')?[this.identity]:[]});}
  async end(){Physical.closed++;this._ending=true;}
  ref(){} unref(){}
}
for(const phase of ['replacement','reconnect','seeding','child API','cleanup']) test(`R1 ${phase}: reject changed physical identity before DDL/DML`,async()=>{
  Physical.identities=[good,{...good,database:'unexpected'}];Physical.queries=[];Physical.closed=0;
  class Guarded extends Physical {}
  Guarded.prototype.connect=guardedConnect(Physical.prototype.connect as Client['connect'],config) as typeof Physical.prototype.connect;
  const pool=new Pool({max:1,Client:Guarded} as never);
  try{
    const first=await pool.connect();await first.query('SELECT 1');first.release(true);
    const before=Physical.queries.length;
    await assert.rejects(pool.query(phase==='cleanup'?'DROP SCHEMA owned_fixture CASCADE':'INSERT INTO fixture_table VALUES (1)'),/BLOCKED/);
    assert.ok(Physical.queries.slice(before).every(q=>/^(BEGIN READ ONLY|SELECT current_database|ROLLBACK)/.test(q)));
    assert.ok(Physical.closed>=2);
  }finally{await pool.end();}
});
test('R1 verification barrier blocks callback until verification completes',async()=>{
  let allow!:()=>void;const pending=new Promise<void>(r=>{allow=r;});let available=false;
  const gate=connectionGate(async()=>{},async()=>{await pending;},async()=>{}).then(()=>{available=true;});
  await Promise.resolve();assert.equal(available,false);allow();await gate;assert.equal(available,true);
});
for(const scenario of ['A succeeds B fails','A fails B succeeds','both fail','both succeed','cleanup fails','reverse completion'])test(`R2 ${scenario}`,async()=>{
  const closed:string[]=[];const original=new Error('initialization');
  const factories=['A','B'].map((name,index)=>async()=>{
    if(scenario==='reverse completion'&&index===0)await new Promise(r=>setTimeout(r,10));
    if(scenario==='both fail'||scenario==='A succeeds B fails'&&index===1||scenario==='A fails B succeeds'&&index===0||scenario==='cleanup fails'&&index===1)throw original;
    return{async close(){closed.push(name);if(scenario==='cleanup fails')throw new Error('cleanup');}};
  });
  if(['both succeed','reverse completion'].includes(scenario)){
    const resources=await acquireFixtures(factories);await Promise.all(resources.map(r=>r.close()));assert.deepEqual(closed.sort(),['A','B']);
  }else{
    await assert.rejects(acquireFixtures(factories),error=>error instanceof AcquisitionFailure&&error.initializationErrors.includes(original)&&error.cleanupErrors.length===(scenario==='cleanup fails'?1:0));
    assert.deepEqual(closed,scenario==='both fail'?[]:[scenario==='A fails B succeeds'?'B':'A']);
  }
});
test('R3 deterministic manifest changes for tracked/untracked/deleted files and excludes secrets',async()=>{
  const root=await mkdtemp(join(tmpdir(),'kanzus-fingerprint-'));
  let untracked=false;
  const inspect=(args:string[]) => {
    if(args[0]==='ls-files') return args.includes('--others') ? (untracked?'apps/b.ts\0':'') : 'apps/a.ts\0.env\0apps/credentials.json\0';
    if(args[0]==='rev-parse')return 'baseline';
    if(args[0]==='branch')return 'fixture';
    if(args[0]==='diff')return 'apps/a.ts\0';
    return ' M apps/a.ts';
  };
  const snapshot=()=>sourceFingerprint(root,inspect);
  try{
    await mkdir(join(root,'apps'));await writeFile(join(root,'apps','a.ts'),'export {};');
    const first=await snapshot();assert.equal(first.aggregate,(await snapshot()).aggregate);
    await writeFile(join(root,'.env'),'SECRET=never-manifest');assert.equal(first.aggregate,(await snapshot()).aggregate);
    await writeFile(join(root,'apps','a.ts'),'export const changed=true;');const second=await snapshot();assert.notEqual(first.aggregate,second.aggregate);assert.equal(sameSource(first,second),false);assert.deepEqual(second.changedTracked,['apps/a.ts']);
    await writeFile(join(root,'apps','b.ts'),'export {};');untracked=true;const third=await snapshot();assert.notEqual(second.aggregate,third.aggregate);assert.deepEqual(third.untracked,['apps/b.ts']);
    await rm(join(root,'apps','a.ts'));const fourth=await snapshot();assert.notEqual(third.aggregate,fourth.aggregate);assert.deepEqual(fourth.deleted,['apps/a.ts']);
    assert.ok(!JSON.stringify(fourth).includes('never-manifest'));
    assert.equal(relevantSource('storage/students.json'),false);assert.equal(relevantSource('apps/.env'),false);
  }finally{await rm(root,{recursive:true,force:true});}
});

test('R2 successful acquisitions still report cleanup errors',async()=>{
  let otherClosed=false;
  await assert.rejects(closeFixtures([{close:async()=>{throw new Error('cleanup');}},{close:async()=>{otherClosed=true;}}]),e=>e instanceof AcquisitionFailure&&e.initializationErrors.length===0&&e.cleanupErrors.length===1);
  assert.equal(otherClosed,true);
});

// Exercise the real runner's argument construction, readiness and cleanup without SQL.
// Only the application entrypoint is replaced by an owned HTTP probe; actual safety
// and identity preload modules and their order are preserved in real child processes.
async function esmRunnerProbe(removeChildIdentity = false) {
  const directory = await mkdtemp(join(tmpdir(), 'kanzus-esm- entry with spaces-'));
  const entry = join(directory, 'http probe.mjs');
  await writeFile(entry, `import http from 'node:http';
    const index=process.argv.indexOf('--port');
    const proxy=index>=0?process.env.API_PROXY_TARGET:null;
    const port=Number(index>=0?process.argv[index+1]:process.env.PORT);
    http.createServer(async(req,res)=>{
      if(proxy){const reply=await fetch(proxy+req.url);res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(await reply.text());}
      else{res.setHeader('Content-Type','application/json');res.end('{"probe":true}');}
    }).listen(port,'127.0.0.1');`);
  const keys = ['DATABASE_URL','TEST_DATABASE_URL','TEST_DATABASE_ALLOWED_TARGETS'] as const;
  const saved = Object.fromEntries(keys.map(key => [key,process.env[key]]));
  const metadataUrl=new URL(config.connectionString);
  metadataUrl.hostname='127.0.0.1';metadataUrl.port='55432';
  process.env.TEST_DATABASE_URL=metadataUrl.href;
  const applicationUrl=new URL(metadataUrl);
  applicationUrl.username='kanzus_app';applicationUrl.hostname='localhost';applicationUrl.port='5432';applicationUrl.pathname='/kanzus_cbt';
  process.env.DATABASE_URL=applicationUrl.href;
  process.env.TEST_DATABASE_ALLOWED_TARGETS=JSON.stringify([{host:'127.0.0.1',port:55432,database:'kanzus_cbt_test',role:'kanzus_test',serverAddress:'127.0.0.1',serverPort:55432}]);
  const original = childProcess.spawn;
  const children: ChildProcess[] = [];
  const seen: Array<{guard:boolean;identity:boolean;vite:boolean}> = [];
  const cleanup = new Cleanup();
  childProcess.spawn = ((command: string, args: readonly string[] = [], options: SpawnOptions = {}) => {
    const rewritten = [...args];
    const guard = new URL('./database-preload.ts', new URL('../integration/support/', import.meta.url)).href;
    const identity = new URL('./server-identity.mjs', new URL('../integration/support/', import.meta.url)).href;
    const specifiers = args.filter((_value,index) => index>0 && args[index-1]==='--import' && args[index]!=='tsx/esm');
    for (const specifier of specifiers) assert.equal(new URL(specifier).protocol,'file:');
    const vite = args.includes('--port');
    assert.ok(specifiers.includes(guard),'API and Vite must retain the actual database guard preload');
    if (!vite) assert.ok(specifiers.includes(identity),'API must retain the actual nonce identity preload');
    const entryIndex = args.findIndex(arg => /[\\/]dist[\\/]server\.js$|[\\/]vite[\\/]bin[\\/]vite\.js$/.test(arg));
    assert.ok(entryIndex>=0);
    rewritten[entryIndex]=entry;
    const env={...options.env};
    if(removeChildIdentity) delete env.TEST_APPLICATION_IDENTITY;
    seen.push({guard:specifiers.includes(guard),identity:specifiers.includes(identity),vite});
    const child=original(command,rewritten,{...options,env});
    children.push(child);
    return child;
  }) as typeof childProcess.spawn;
  syncBuiltinESMExports();
  try {
    if(removeChildIdentity) await assert.rejects(startTestServers(cleanup,process.env.TEST_DATABASE_URL,true),/BLOCKED/);
    else {
      const origin=await startTestServers(cleanup,process.env.TEST_DATABASE_URL,true);
      const reply=await fetch(origin+'/api/health');
      assert.equal(reply.status,200);
      assert.ok(reply.headers.get('x-test-server'),'Real identity preload and Vite proxy must preserve readiness nonce');
      assert.deepEqual(await reply.json(),{probe:true});
      assert.deepEqual(seen,[{guard:true,identity:true,vite:false},{guard:true,identity:false,vite:true}]);
    }
  } finally {
    childProcess.spawn=original;syncBuiltinESMExports();
    for(const key of keys){if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];}
    try { await cleanup.close(); }
    finally {
      assert.equal(dirname(resolve(directory)),resolve(tmpdir()));
      assert.ok(basename(directory).startsWith('kanzus-esm-'));
      await rm(directory,{recursive:true,force:true});
    }
  }
  assert.ok(children.length>0);
  assert.ok(children.every(child=>child.exitCode!==null||child.signalCode!==null),'Every owned child must be stopped by the actual cleanup');
}

test('ESM preload: actual API/Vite runner retains guard, nonce and child cleanup',async()=>{
  await esmRunnerProbe();
});

test('ESM preload: actual child refuses missing guard identity before HTTP startup',async()=>{
  await esmRunnerProbe(true);
});

test('ESM preload: actual identity module loads through a file URL containing spaces',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'kanzus-esm- preload with spaces-'));
  const target=join(directory,'identity module with spaces.mjs');
  const source=fileURLToPath(new URL('../integration/support/server-identity.mjs',import.meta.url));
  let child:ChildProcess|undefined;
  try {
    await copyFile(source,target);
    assert.equal(await readFile(target,'utf8'),await readFile(source,'utf8'));
    const specifier=pathToFileURL(target).href;
    assert.equal(new URL(specifier).protocol,'file:');assert.ok(specifier.includes('%20'));
    child=spawn(process.execPath,['--import',specifier,'--input-type=module','-e',`import http from 'node:http';
      const server=http.createServer((_req,res)=>res.end('probe'));
      server.listen(0,'127.0.0.1',()=>process.stdout.write(String(server.address().port)+'\\n'));`],
      {env:{...process.env,TEST_SERVER_NONCE:'esm-preload-probe'},stdio:['ignore','pipe','pipe'],windowsHide:true});
    let output='';let errors='';
    child.stdout!.on('data',data=>{output+=data.toString();});
    child.stderr!.on('data',data=>{errors+=data.toString();});
    for(let i=0;i<100&&!/^\d+\r?\n/.test(output);i++){
      if(child.exitCode!==null)throw new Error('Owned ESM smoke child exited before listening');
      await new Promise(resolve=>setTimeout(resolve,25));
    }
    assert.match(output,/^\d+\r?\n/);
    const reply=await fetch('http://127.0.0.1:'+Number(output.trim()));
    assert.equal(reply.status,200);assert.ok(reply.headers.get('x-test-server')==='esm-preload-probe');
    assert.equal(errors.includes('ERR_UNSUPPORTED_ESM_URL_SCHEME'),false);
  } finally {
    if(child&&child.exitCode===null&&child.signalCode===null){child.kill('SIGTERM');await once(child,'exit');}
    assert.equal(dirname(resolve(directory)),resolve(tmpdir()));assert.ok(basename(directory).startsWith('kanzus-esm-'));
    await rm(directory,{recursive:true,force:true});
  }
});
