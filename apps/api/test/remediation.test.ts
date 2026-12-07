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
