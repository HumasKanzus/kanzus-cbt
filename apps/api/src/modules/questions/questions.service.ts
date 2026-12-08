import { randomUUID } from 'node:crypto';
import { sql, type SQL } from 'drizzle-orm';
import { bankInput, questionInput, type BankInput, type Bank, type Question, type QuestionInput } from '@kanzus/shared';
import { AcademicService, rows, invalid } from '../academic/academic.service.js';
import { AuthService, forbidden, type RequestMeta } from '../auth/auth.service.js';
import type { AuthRepository, UserRow } from '../auth/auth.repository.js';
import sharp from 'sharp';

export function duplicateContent(content:QuestionInput):QuestionInput {
 const mapping=new Map(content.options.map(o=>[o.id,randomUUID()]));
 return questionInput.parse({...content,options:content.options.map(o=>({...o,id:mapping.get(o.id)!})),correct_ids:content.correct_ids.map(id=>mapping.get(id)!)});
}
export async function decodeImage(file:string){
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(file))throw invalid('Gambar base64 tidak valid.');
 const bytes=Buffer.from(file,'base64');if(bytes.length>2*1024*1024)throw invalid('Gambar maksimum 2 MiB.');
 try{
  const image=sharp(bytes,{limitInputPixels:16000000,animated:false,failOn:'warning'});const metadata=await image.metadata();
  if(!['jpeg','png','webp'].includes(metadata.format??'')||(metadata.pages??1)>1)throw new Error('format');
  const data=await image.rotate().webp({quality:90}).toBuffer();if(data.length>2*1024*1024)throw new Error('size');
  return data;
 }catch{throw invalid('Isi gambar harus JPEG, PNG, atau WebP valid, satu frame, maksimum 16 megapiksel.');}
}
export class QuestionService {
 constructor(readonly auth:AuthService){}
 async actor(repo:AuthRepository,actor:UserRow,unit:string){
  const user=await new AcademicService(this.auth).scope(repo,actor,unit);
  if(user.role==='STUDENT')throw forbidden();return user;
 }
 teacherScope(user:UserRow,context:{year_id:string;semester_id:string;subject_id:string;class_id:string},unit:string):SQL {
  return sql`exists(select 1 from academic_assignments a join academic_years y on y.id=a.year_id join academic_semesters s on s.id=a.semester_id join academic_classes c on c.id=a.class_id join academic_subjects sub on sub.id=a.subject_id where a.unit_id=${unit} and a.teacher_id=${user.id} and a.year_id=${context.year_id} and a.semester_id=${context.semester_id} and a.subject_id=${context.subject_id} and a.class_id=${context.class_id} and a.active and y.active and s.active and c.active and sub.active)`;
 }
 async context(repo:AuthRepository,user:UserRow,unit:string,input:BankInput){
  const found=await rows(repo,sql`select c.id from academic_classes c join academic_semesters s on s.year_id=c.year_id and s.unit_id=c.unit_id join academic_subjects sub on sub.unit_id=c.unit_id where c.id=${input.class_id} and c.unit_id=${unit} and c.year_id=${input.year_id} and s.id=${input.semester_id} and sub.id=${input.subject_id}`);
  if(!found.length)throw invalid('Kelas, semester, tahun dan mapel harus berasal dari konteks unit yang sama.');
  if(user.role==='TEACHER'&&!(await rows(repo,sql`select 1 where ${this.teacherScope(user,input,unit)}`)).length)throw forbidden();
 }
 async bank(repo:AuthRepository,actor:UserRow,unit:string,id:string){
  const user=await this.actor(repo,actor,unit);
  const bank=(await rows<Bank>(repo,sql`select b.*,u.display_name as owner_name,y.name as year_name,s.name as semester_name,sub.name as subject_name,c.name as class_name,(select count(*)::int from bank_questions q where q.bank_id=b.id and q.content->>'status'='ACTIVE') as question_count,coalesce((select sum((q.content->>'weight')::numeric)::float8 from bank_questions q where q.bank_id=b.id and q.content->>'status'='ACTIVE'),0)::float8 as total_weight from question_banks b join auth_users u on u.id=b.owner_id join academic_years y on y.id=b.year_id join academic_semesters s on s.id=b.semester_id join academic_subjects sub on sub.id=b.subject_id join academic_classes c on c.id=b.class_id where b.id=${id} and b.unit_id=${unit}`))[0];
  if(!bank)throw forbidden();
  if(user.role==='TEACHER'){
   if(bank.owner_id!==user.id)throw forbidden();
   await this.context(repo,user,unit,bank);
  }
  return bank;
 }
 async list(actor:UserRow,unit:string){
  const repo=this.auth.repo;const user=await this.actor(repo,actor,unit);
  // Filter before projecting any bank metadata or keys.
  const ids=await rows<{id:string}>(repo,sql`select b.id from question_banks b where b.unit_id=${unit} ${user.role==='TEACHER'?sql`and b.owner_id=${user.id} and exists(select 1 from academic_assignments a join academic_years y on y.id=a.year_id join academic_semesters s on s.id=a.semester_id join academic_classes c on c.id=a.class_id join academic_subjects sub on sub.id=a.subject_id where a.teacher_id=${user.id} and a.unit_id=b.unit_id and a.year_id=b.year_id and a.semester_id=b.semester_id and a.class_id=b.class_id and a.subject_id=b.subject_id and a.active and y.active and s.active and c.active and sub.active)`:sql``} order by b.updated_at desc,b.id`);
  // Small-school MVP; same authorization is repeated on detail.
  return {items:await Promise.all(ids.map(r=>this.bank(repo,user,unit,r.id)))};
 }
 async questions(repo:AuthRepository,bank:string){return rows<Question>(repo,sql`select q.*,i.id as image_id from bank_questions q left join question_images i on i.question_id=q.id where q.bank_id=${bank} order by q.position,q.id`);}
 async detail(actor:UserRow,unit:string,id:string){const bank=await this.bank(this.auth.repo,actor,unit,id);return {bank,questions:await this.questions(this.auth.repo,id)};}
 async audit(repo:AuthRepository,actor:UserRow,unit:string,event:string,meta:RequestMeta){await repo.audit({...meta,actorId:actor.id,unitId:unit,event,outcome:'SUCCESS'});}
 async draft(repo:AuthRepository,bank:Bank){
  if(bank.status==='ARCHIVED')throw invalid('Bank diarsipkan. Kembalikan ke DRAFT sebelum mengedit.');
  await repo.db.execute(sql`update question_banks set status='DRAFT',updated_at=now() where id=${bank.id}`);
 }
 async saveBank(actor:UserRow,unit:string,body:unknown,meta:RequestMeta,id?:string){
  const input=bankInput.parse(body);
  return this.auth.repo.transaction(async repo=>{
   const user=await this.actor(repo,actor,unit);const old=id?await this.bank(repo,user,unit,id):null;
   if(old)await this.draft(repo,old);
   await this.context(repo,user,unit,input);
   const result=old?await rows<{id:string}>(repo,sql`update question_banks set year_id=${input.year_id},semester_id=${input.semester_id},class_id=${input.class_id},subject_id=${input.subject_id},title=${input.title},description=${input.description},updated_at=now() where id=${old.id} returning id`):await rows<{id:string}>(repo,sql`insert into question_banks(unit_id,year_id,semester_id,class_id,subject_id,owner_id,title,description) values(${unit},${input.year_id},${input.semester_id},${input.class_id},${input.subject_id},${user.id},${input.title},${input.description}) returning id`);
   await this.audit(repo,user,unit,old?'QUESTION_BANK_UPDATED':'QUESTION_BANK_CREATED',meta);return result[0]!;
  });
 }
 async status(actor:UserRow,unit:string,id:string,status:'DRAFT'|'READY'|'ARCHIVED',meta:RequestMeta){
  return this.auth.repo.transaction(async repo=>{
   const bank=await this.bank(repo,actor,unit,id);
   if(status==='READY'){
    await this.context(repo,await this.actor(repo,actor,unit),unit,bank);
    const questions=await this.questions(repo,id);
    if(!questions.some(q=>q.content.status==='ACTIVE'))throw invalid('READY memerlukan minimal satu soal aktif.');
    for(const q of questions){const parsed=questionInput.safeParse(q.content);if(!parsed.success)throw invalid(`Soal nomor ${q.position}: ${parsed.error.issues[0]!.message}`);}
   }
   await repo.db.execute(sql`update question_banks set status=${status},updated_at=now() where id=${id}`);
   await this.audit(repo,actor,unit,`QUESTION_BANK_${status}`,meta);return {success:true};
  });
 }
 async question(repo:AuthRepository,bank:string,id:string){const q=(await this.questions(repo,bank)).find(q=>q.id===id);if(!q)throw forbidden();return q;}
 async insert(repo:AuthRepository,bank:string,content:QuestionInput){
  const count=(await rows<{n:number}>(repo,sql`select count(*)::int as n from bank_questions where bank_id=${bank}`))[0]!.n;
  if(count>=1000)throw invalid('Maksimum 1000 soal per bank.');
  return (await rows<{id:string}>(repo,sql`insert into bank_questions(bank_id,position,content) values(${bank},(select coalesce(max(position),0)+1 from bank_questions where bank_id=${bank}),${JSON.stringify(content)}::jsonb) returning id`))[0]!;
 }
 async saveQuestion(actor:UserRow,unit:string,bankId:string,body:unknown,meta:RequestMeta,id?:string){
  const content=questionInput.parse(body);
  return this.auth.repo.transaction(async repo=>{
   const bank=await this.bank(repo,actor,unit,bankId);if(id)await this.question(repo,bankId,id);await this.draft(repo,bank);
   const result=id?(await rows<{id:string}>(repo,sql`update bank_questions set content=${JSON.stringify(content)}::jsonb,updated_at=now() where id=${id} and bank_id=${bankId} returning id`))[0]!:await this.insert(repo,bankId,content);
   await this.audit(repo,actor,unit,'QUESTION_SAVED',meta);return result;
  });
 }
 async remove(actor:UserRow,unit:string,bankId:string,id:string|undefined,meta:RequestMeta){
  return this.auth.repo.transaction(async repo=>{
   const bank=await this.bank(repo,actor,unit,bankId);await this.draft(repo,bank);
   if(id)await this.question(repo,bankId,id);
   // No exam references exist in Phase 3. Future snapshots must reference copies, not mutable source rows.
   const target=id?sql`q.id=${id}`:sql`q.bank_id=${bankId}`;
   await repo.db.execute(sql`delete from question_images where question_id in(select q.id from bank_questions q where q.bank_id=${bankId} and ${target})`);
   await repo.db.execute(sql`delete from bank_questions q where q.bank_id=${bankId} and ${target}`);
   if(!id)await repo.db.execute(sql`delete from question_banks where id=${bankId}`);
   await this.audit(repo,actor,unit,id?'QUESTION_DELETED':'QUESTION_BANK_DELETED',meta);return {success:true};
  });
 }
 async reorder(actor:UserRow,unit:string,id:string,ids:string[],meta:RequestMeta){
  return this.auth.repo.transaction(async repo=>{
   const bank=await this.bank(repo,actor,unit,id);const existing=await this.questions(repo,id);
   if(ids.length!==existing.length||new Set(ids).size!==ids.length||existing.some(q=>!ids.includes(q.id)))throw invalid('Urutan harus memuat semua ID soal tepat sekali.');
   await this.draft(repo,bank);
   await repo.db.execute(sql`update bank_questions set position=position+100000 where bank_id=${id}`);
   for(const [i,qid] of ids.entries())await repo.db.execute(sql`update bank_questions set position=${i+1},updated_at=now() where id=${qid} and bank_id=${id}`);
   await this.audit(repo,actor,unit,'QUESTIONS_REORDERED',meta);return {success:true};
  });
 }
 async duplicate(actor:UserRow,unit:string,bankId:string,questionId:string|undefined,meta:RequestMeta){
  return this.auth.repo.transaction(async repo=>{
   const bank=await this.bank(repo,actor,unit,bankId);
   let destination=bankId;
   if(questionId)await this.draft(repo,bank);
   else{
    const user=await this.actor(repo,actor,unit);await this.context(repo,user,unit,bank);
    destination=(await rows<{id:string}>(repo,sql`insert into question_banks(unit_id,year_id,semester_id,subject_id,class_id,owner_id,title,description) values(${unit},${bank.year_id},${bank.semester_id},${bank.subject_id},${bank.class_id},${user.id},${(bank.title+' (salinan)').slice(0,200)},${bank.description}) returning id`))[0]!.id;
   }
   const questions=questionId?[await this.question(repo,bankId,questionId)]:await this.questions(repo,bankId);let newId=destination;
   for(const q of questions){
    newId=(await this.insert(repo,destination,duplicateContent(q.content))).id;
    await repo.db.execute(sql`insert into question_images(question_id,data,mime) select ${newId},data,mime from question_images where question_id=${q.id}`);
   }
   await this.audit(repo,actor,unit,questionId?'QUESTION_DUPLICATED':'QUESTION_BANK_DUPLICATED',meta);return {id:questionId?newId:destination};
  });
 }
 async image(actor:UserRow,unit:string,bankId:string,questionId:string){
  await this.bank(this.auth.repo,actor,unit,bankId);await this.question(this.auth.repo,bankId,questionId);
  const image=(await this.auth.repo.db.execute(sql`select data,mime from question_images where question_id=${questionId}`)).rows[0];
  if(!image)throw invalid('Soal tidak memiliki gambar.');return image as {data:Buffer;mime:string};
 }
 async setImage(actor:UserRow,unit:string,bankId:string,questionId:string,file:string|null,meta:RequestMeta){
  // Authorize before decoding; recheck under the same auth/academic mutation lock before writing.
  await this.bank(this.auth.repo,actor,unit,bankId);await this.question(this.auth.repo,bankId,questionId);
  const data=file===null?null:await decodeImage(file);
  return this.auth.repo.transaction(async repo=>{
   const bank=await this.bank(repo,actor,unit,bankId);await this.question(repo,bankId,questionId);await this.draft(repo,bank);
   await repo.db.execute(sql`delete from question_images where question_id=${questionId}`);
   if(data)await repo.db.execute(sql`insert into question_images(question_id,data,mime) values(${questionId},${data},'image/webp')`);
   await repo.db.execute(sql`update bank_questions set updated_at=now() where id=${questionId}`);
   await this.audit(repo,actor,unit,'QUESTION_IMAGE_CHANGED',meta);return {success:true};
  });
 }
}
