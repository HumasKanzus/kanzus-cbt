import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import ExcelJS from 'exceljs';
import type {FastifyInstance,HTTPMethods} from 'fastify';
import {sql} from 'drizzle-orm';
import {buildApp} from '../src/app.js';
import {createTestDatabase} from './test-database.js';
import {Cleanup} from './support/lifecycle.js';
import {createArtifacts} from './support/artifacts.js';
type Body={id:string;items:Array<Record<string,unknown>>;placements:Array<Record<string,unknown>>;credentials:Array<{username:string;password:string}>;count:number;valid:boolean;errors:Array<{row:number;message:string}>;[key:string]:unknown};
class Client {
 cookie='';csrf='';
 constructor(readonly app:FastifyInstance){}
 async call(method:HTTPMethods,url:string,payload?:unknown,csrf=true){const r=await this.app.inject({method,url,headers:{host:'school.test',origin:'http://school.test','content-type':'application/json',cookie:this.cookie,'x-csrf-token':csrf?this.csrf:''},...(payload===undefined?{}:{payload:JSON.stringify(payload)})});const cookie=r.headers['set-cookie'];if(cookie)this.cookie=(Array.isArray(cookie)?cookie[0]!:cookie).split(';')[0]!;const body=(r.statusCode===204?{}:r.json()) as Body;if(typeof body.csrfToken==='string')this.csrf=body.csrfToken;return{status:r.statusCode,body,headers:r.headers};}
 async login(username:string,password:string){await this.call('GET','/api/auth/session');assert.equal((await this.call('POST','/api/auth/login',{username,password})).status,200);}
}
async function workbook(kind:'students'|'teachers',data:string[][]){const w=new ExcelJS.Workbook();const s=w.addWorksheet('Data');s.addRow(kind==='students'?['NIS','NAMA_LENGKAP','USERNAME','KELAS']:['NAMA_LENGKAP','USERNAME']);data.forEach(row=>s.addRow(row));return Buffer.from(await w.xlsx.writeBuffer()).toString('base64');}
test('FASE 2 academic master data — real PostgreSQL and existing safety guard',async t=>{
 const cleanup=new Cleanup();const artifacts=await createArtifacts('phase2-integration');const checks:string[]=[];let status:'PASS'|'FAIL'='FAIL';
 try{
 const f=await createTestDatabase();cleanup.add(()=>f.close());const app=await buildApp(f.env,f.database.check,f.database.db);cleanup.add(()=>app.close());
 const sa=new Client(app),admin=new Client(app),teacher=new Client(app),student=new Client(app),other=new Client(app);await sa.login('super',f.password);await admin.login('admina',f.password);await teacher.login('teachera',f.password);await student.login('studenta',f.password);await other.login('adminb',f.password);
 const base=`/api/academic/${f.unitA.id}`,outside=`/api/academic/${f.unitB.id}`;const pass=()=>`Unique-${randomBytes(20).toString('hex')}`;
 const create=async(kind:string,input:unknown,client=sa)=>{const r=await client.call('POST',`${base}/${kind}`,input);assert.equal(r.status,201);assert.equal(typeof r.body.id,'string');return r.body.id;};
 const run=async(name:string,body:()=>Promise<void>)=>{let passed=false;await t.test(name,async()=>{try{await body();passed=true;}catch{throw new Error(`Academic scenario failed: ${name}`);}});if(!passed)throw new Error('Academic scenario failed');checks.push(name);};
 const yearInput={name:'2026/2027',start_date:'2026-07-01',end_date:'2027-06-30',active:true};let year='',sem='',a='',b='',subject='',assignment='',newStudent='',newTeacher='';
 await run('Phase 1 data survives the additive Phase 2 migration',async()=>{
  let legacyId='';
  const upgrade=await createTestDatabase({beforeMigration:async(file,client)=>{
    if(!file.startsWith('0002_'))return;
    legacyId=(await client.query("insert into education_units(code,name) values('LEGACY','Legacy retained') returning id")).rows[0].id as string;
    await client.query("insert into auth_users(username,display_name,password_hash,role) values('legacy-fixture','Legacy retained','fixture-only-not-a-credential','STUDENT')");
  }});
  try {assert.ok((await upgrade.repo.allUnits()).some(u=>u.id===legacyId));assert.equal((await upgrade.repo.userByUsername('legacy-fixture'))!.displayName,'Legacy retained');}
  finally {await upgrade.close();}
 });
 await run('Super Admin creates and edits year, semester, class and subject',async()=>{
  year=await create('years',yearInput);sem=await create('semesters',{year_id:year,name:'GANJIL',start_date:'2026-07-01',end_date:'2026-12-31',active:true});a=await create('classes',{year_id:year,name:'VII A',grade:'VII',active:true});b=await create('classes',{year_id:year,name:'VII B',grade:'VII',active:true});subject=await create('subjects',{code:'MAT',name:'Matematika',active:true});
  assert.equal((await sa.call('PUT',`${base}/subjects/${subject}`,{code:'MAT',name:'Matematika Dasar',active:true})).status,200);
 });
 await run('Admin Unit manages own unit and is denied every other-unit collection',async()=>{
  assert.equal((await admin.call('GET',`${base}/years`)).status,200);
  await create('subjects',{code:'IPA',name:'Ilmu Pengetahuan Alam',active:true},admin);
  for(const kind of ['years','semesters','classes','subjects','students','teachers','placements','assignments','summary'])assert.equal((await admin.call('GET',`${outside}/${kind}`)).status,403);
 });
 await run('Duplicate academic names/codes and invalid dates are rejected',async()=>{
  assert.equal((await sa.call('POST',`${base}/years`,yearInput)).status,409);
  assert.equal((await sa.call('POST',`${base}/classes`,{year_id:year,name:'vii a',grade:'VII',active:true})).status,409);
  assert.equal((await sa.call('POST',`${base}/subjects`,{code:'mat',name:'Duplikat',active:true})).status,409);
  assert.equal((await sa.call('POST',`${base}/semesters`,{year_id:year,name:'GENAP',start_date:'2025-01-01',end_date:'2026-01-01',active:true})).status,400);
  assert.equal((await sa.call('POST',`${base}/years`,{...yearInput,name:'Invalid',start_date:'2028-01-01'})).status,400);
 });
 await run('Only one academic year/semester context is active; history remains',async()=>{
  const next=await create('years',{...yearInput,name:'2027/2028',start_date:'2027-07-01',end_date:'2028-06-30'});
  const list=(await sa.call('GET',`${base}/years`)).body.items;assert.equal(list.filter(x=>x.active).length,1);assert.equal(list.find(x=>x.id===year)?.active,false);
  assert.equal((await sa.call('PUT',`${base}/years/${year}`,yearInput)).status,200);
  assert.equal((await sa.call('PUT',`${base}/semesters/${sem}`,{year_id:year,name:'GANJIL',start_date:'2026-07-01',end_date:'2026-12-31',active:true})).status,200);assert.ok(next);
 });
 await run('Student and teacher creation reuse existing account policy and membership',async()=>{
  newStudent=await create('students',{mode:'create',username:'academic-student',displayName:'Siswa Akademik',nis:'00019',active:true,temporaryPassword:pass()});
  newTeacher=await create('teachers',{mode:'create',username:'academic-teacher',displayName:'Guru Akademik',nis:null,active:true,temporaryPassword:pass()});
  assert.equal((await f.repo.userById(newStudent))!.mustChangePassword,true);assert.equal((await f.repo.userMemberships(newStudent))[0]!.nis,'00019');
  assert.equal((await admin.call('PUT',`${base}/teachers/${newTeacher}`,{mode:'edit',username:'academic-teacher',displayName:'Guru Diperbarui',nis:null,active:true})).status,200);
 });
 await run('NIS uniqueness is per unit, and duplicate account/NIS writes roll back',async()=>{
  const before=(await sa.call('GET',`${base}/students`)).body.items.length;
  assert.equal((await sa.call('POST',`${base}/students`,{mode:'create',username:'academic-duplicate',displayName:'Duplikat',nis:'00019',active:true,temporaryPassword:pass()})).status,409);
  assert.equal((await sa.call('GET',`${base}/students`)).body.items.length,before);assert.equal(await f.repo.userByUsername('academic-duplicate'),undefined);
 });
 await run('Existing teacher account can be linked without duplicating credentials',async()=>{
  const r=await sa.call('POST',`${base}/teachers`,{mode:'link',username:'teacherb',displayName:'Guru Lintas Unit',nis:null,active:true});assert.equal(r.status,201);assert.equal(r.body.id,f.accounts.teacherb!.id);
  const memberships=await f.repo.userMemberships(f.accounts.teacherb!.id);assert.equal(memberships.length,2);
  assert.equal((await admin.call('PUT',`${base}/teachers/${f.accounts.teacherb!.id}`,{mode:'edit',username:'teacherb',displayName:'Tidak Diizinkan',nis:null,active:false})).status,403);
 });
 await run('Student transfer keeps history and exactly one active placement per year',async()=>{
  const first=await create('placements',{user_id:f.accounts.studenta!.id,year_id:year,class_id:a,active:true});
  await create('placements',{user_id:f.accounts.studenta!.id,year_id:year,class_id:b,active:true});
  const history=(await sa.call('GET',`${base}/placements`)).body.items.filter(x=>x.user_id===f.accounts.studenta!.id);assert.equal(history.length,2);assert.equal(history.filter(x=>x.active).length,1);assert.equal(history.find(x=>x.id===first)?.active,false);
  await create('placements',{user_id:newStudent,year_id:year,class_id:a,active:true});
 });
 await run('Explicit teaching assignments prevent duplicate and cross-unit relations',async()=>{
  assignment=await create('assignments',{teacher_id:f.accounts.teachera!.id,year_id:year,semester_id:sem,class_id:b,subject_id:subject,active:true});
  assert.equal((await sa.call('POST',`${base}/assignments`,{teacher_id:f.accounts.teachera!.id,year_id:year,semester_id:sem,class_id:b,subject_id:subject,active:true})).status,409);
  const foreignYear=(await other.call('POST',`${outside}/years`,yearInput)).body.id;
  assert.equal((await sa.call('POST',`${base}/classes`,{year_id:foreignYear,name:'INVALID',grade:'X',active:true})).status,400);
  assert.equal((await admin.call('POST',`${base}/assignments`,{teacher_id:f.accounts.teacherb!.id,year_id:year,semester_id:sem,class_id:a,subject_id:subject,active:true})).status,201);
 });
 await run('Teacher reads only explicitly assigned classes and students; labels grant no access',async()=>{
  const classes=(await teacher.call('GET',`${base}/classes`)).body.items;assert.deepEqual(classes.map(x=>x.id),[b]);
  const students=(await teacher.call('GET',`${base}/students`)).body.items;assert.ok(students.some(x=>x.id===f.accounts.studenta!.id));assert.ok(!students.some(x=>x.id===newStudent));
  assert.equal((await teacher.call('POST',`${base}/subjects`,{code:'DENIED',name:'Denied',active:true})).status,403);
  assert.equal((await teacher.call('GET',`${outside}/students`)).status,403);
 });
 await run('Teacher rosters exclude ineligible students while administrators retain placement history',async()=>{
  const id=f.accounts.studenta!.id;
  const verify=async(eligible:boolean)=>{
   const students=await teacher.call('GET',`${base}/students`);assert.equal(students.status,200);assert.equal(students.body.items.some(row=>row.id===id),eligible);
   const placements=await teacher.call('GET',`${base}/placements`);assert.equal(placements.status,200);assert.equal(placements.body.items.some(row=>row.user_id===id),eligible);
   const classes=await teacher.call('GET',`${base}/classes`);assert.equal(classes.status,200);assert.equal(classes.body.items.find(row=>row.id===b)!.student_count,eligible?1:0);
   for(const manager of [sa,admin]){
    const history=await manager.call('GET',`${base}/placements`);assert.equal(history.status,200);
    const retained=history.body.items.filter(row=>row.user_id===id);assert.equal(retained.length,2);assert.equal(retained.filter(row=>row.active).length,1);
   }
  };
  try{
   await verify(true);
   await f.repo.updateUser(id,{active:false});await verify(false);
   await f.repo.updateUser(id,{active:true,role:'TEACHER'});await verify(false);
   await f.repo.updateUser(id,{role:'STUDENT'});
   await f.database.db.execute(sql`update auth_memberships set active=false where user_id=${id} and unit_id=${f.unitA.id}`);await verify(false);
  }finally{
   await f.repo.updateUser(id,{active:true,role:'STUDENT'});
   await f.database.db.execute(sql`update auth_memberships set active=true where user_id=${id} and unit_id=${f.unitA.id}`);
  }
  await verify(true);
 });
 await run('Revoking explicit assignment removes teacher academic access immediately',async()=>{
  const input={teacher_id:f.accounts.teachera!.id,year_id:year,semester_id:sem,class_id:b,subject_id:subject,active:false};assert.equal((await sa.call('PUT',`${base}/assignments/${assignment}`,input)).status,200);
  assert.equal((await teacher.call('GET',`${base}/students`)).body.items.length,0);
  assert.equal((await sa.call('PUT',`${base}/assignments/${assignment}`,{...input,active:true})).status,200);
 });
 await run('Student sees own placement history and cannot list/manage other identities',async()=>{
  const self=(await student.call('GET',`${base}/me`)).body.placements;assert.ok(self.length>0);assert.ok(self.every(p=>p.user_id===f.accounts.studenta!.id));
  for(const path of ['students','teachers','classes','summary'])assert.equal((await student.call('GET',`${base}/${path}`)).status,403);
  assert.equal((await student.call('POST',`${base}/subjects`,{code:'BAD',name:'Bad',active:true})).status,403);
 });
 await run('Academic endpoints retain authentication and CSRF protections',async()=>{
  assert.equal((await new Client(app).call('GET',`${base}/years`)).status,401);
  assert.equal((await sa.call('POST',`${base}/subjects`,{code:'CSRF',name:'Denied',active:true},false)).status,403);
 });
 await run('Excel student preview preserves zero-prefixed NIS/username and imports atomically',async()=>{
  const file=await workbook('students',[['000001','Siswa Import','000001','VII A'],['000002','Siswa Import Dua','000002','VII A']]);const payload={kind:'students',year_id:year,file};
  const preview=await sa.call('POST',`${base}/import/preview`,payload);assert.equal(preview.body.valid,true);assert.equal((preview.body.rows as Array<{nis:string}>)[0]!.nis,'000001');
  const imported=await sa.call('POST',`${base}/import/confirm`,payload);assert.equal(imported.status,200);assert.equal(imported.headers['cache-control'],'no-store');assert.equal(imported.body.count,2);assert.notEqual(imported.body.credentials[0]!.password,imported.body.credentials[1]!.password);
  const client=new Client(app);await client.login('000001',imported.body.credentials[0]!.password);assert.equal((await client.call('GET','/api/auth/me')).status,200);assert.equal((await client.call('GET',`${base}/classes`)).status,403);
 });
 await run('Excel invalid rows, unknown classes and duplicates reject without partial insert',async()=>{
  const file=await workbook('students',[['00777','Valid Candidate','candidate-first','VII A'],['00778','Unknown Class','candidate-second','UNKNOWN']]);const payload={kind:'students',year_id:year,file};const preview=await sa.call('POST',`${base}/import/preview`,payload);assert.equal(preview.body.valid,false);assert.ok(preview.body.errors.some(e=>e.row===3));
  assert.equal((await sa.call('POST',`${base}/import/confirm`,payload)).status,400);assert.equal(await f.repo.userByUsername('candidate-first'),undefined);
 });
 await run('Excel teacher import provisions usable unique credentials, and re-import never overwrites',async()=>{
  const payload={kind:'teachers',year_id:year,file:await workbook('teachers',[['Guru Import','teacher-import']])};assert.equal((await sa.call('POST',`${base}/import/preview`,payload)).body.valid,true);
  const result=await sa.call('POST',`${base}/import/confirm`,payload);assert.equal(result.headers['cache-control'],'no-store');assert.equal(result.body.count,1);const client=new Client(app);await client.login('teacher-import',result.body.credentials[0]!.password);
  assert.equal((await sa.call('POST',`${base}/import/confirm`,payload)).status,400);
 });
 await run('Backend revalidates changed data after an earlier valid preview',async()=>{
  const payload={kind:'teachers',year_id:year,file:await workbook('teachers',[['Guru Race','teacher-race']])};assert.equal((await sa.call('POST',`${base}/import/preview`,payload)).body.valid,true);
  await create('teachers',{mode:'create',username:'teacher-race',displayName:'Guru Sudah Ada',nis:null,active:true,temporaryPassword:pass()});assert.equal((await sa.call('POST',`${base}/import/confirm`,payload)).status,400);
 });
 await run('Real dashboard counts, class roster and important audit events are available',async()=>{
  const summary=(await admin.call('GET',`${base}/summary`)).body;assert.ok(Number(summary.students)>=4);assert.ok(Number(summary.teachers)>=4);assert.equal(summary.year,'2026/2027');
  const cls=(await sa.call('GET',`${base}/classes`)).body.items.find(c=>c.id===a)!;assert.ok(Number(cls.student_count)>=3);
  const logs=await f.repo.logs([f.unitA.id]);assert.ok(logs.some(x=>x.event==='ACADEMIC_IMPORT'));
 });
 await run('Referenced academic records are retained; incompatible edits cannot corrupt relations',async()=>{
  const secondYear=(await sa.call('GET',`${base}/years`)).body.items.find(x=>x.id!==year)!;
  assert.equal((await sa.call('PUT',`${base}/classes/${a}`,{year_id:secondYear.id,name:'VII A',grade:'VII',active:true})).status,400);
  assert.equal((await sa.call('GET',`${base}/placements`)).body.items.filter(p=>p.active&&p.user_id===f.accounts.studenta!.id).length,1);
 });
 status='PASS';
 }finally{try{await cleanup.close();}catch{status='FAIL';throw new Error('Academic cleanup failed');}finally{await artifacts.finish(status,checks,21);}}
});
