import {randomInt,randomUUID,createHash} from 'node:crypto';
import {sql} from 'drizzle-orm';
import {engineState,hasResponse,type AnswerMutation,type EngineState,type StudentResponse,type QuestionInput} from '@kanzus/shared';
import {AuthRepository,type UserRow} from '../auth/auth.repository.js';
import {type AuthService,type Context,forbidden} from '../auth/auth.service.js';
import {rows} from '../academic/academic.service.js';
import {ExamService,compareExamToken,examInstant} from '../exams/exams.service.js';
import {HttpError} from '../../lib/http-error.js';
type Order=Array<{id:string;options:string[]}>;
type Attempt={id:string;exam_id:string;user_id:string;status:'IN_PROGRESS'|'LOCKED'|'SUBMITTED'|'CANCELLED';started_at:string;deadline_at:string;question_order:Order;violation_count:number;cycle_count:number;last_violation_at:string|null;receipt:EngineState['receipt']};
type Exam={id:string;unit_id:string;status:string;title:string;starts_at:string;ends_at:string;duration_minutes:number;token_hash:string|null;config:{shuffleQuestions:boolean;shuffleOptions:boolean;tokenRequired:boolean;violationPolicy:'DISABLED'|'WARN_ONLY'|'LOCK_AFTER_LIMIT';violationLimit:number}};
export class EngineFault extends HttpError{constructor(status:number,code:string,message:string,readonly conflicts?:Array<{snapshot_id:string;revision:number}>){super(status,code,message);}}
export function shuffled<T>(values:T[]){const result=[...values];for(let i=result.length-1;i>0;i--){const j=randomInt(i+1);[result[i],result[j]]=[result[j]!,result[i]!];}return result;}
export function validateResponse(q:QuestionInput,value:unknown){
 if(value===null)return;
 if(q.type==='MULTIPLE_RESPONSE'){if(!Array.isArray(value)||value.length>6||new Set(value).size!==value.length||value.some(id=>!q.options.some(o=>o.id===id)))throw new EngineFault(400,'ANSWER_INVALID','Pilihan jawaban tidak sesuai soal.');}
 else if(['MULTIPLE_CHOICE','TRUE_FALSE'].includes(q.type)){if(typeof value!=='string'||!q.options.some(o=>o.id===value))throw new EngineFault(400,'ANSWER_INVALID','Pilihan jawaban tidak sesuai soal.');}
 else if(typeof value!=='string'||value.length>(q.type==='ESSAY'?20000:4000))throw new EngineFault(400,'ANSWER_INVALID','Jawaban teks melebihi batas atau tidak sesuai tipe.');
}
const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export class EngineService{
 constructor(readonly auth:AuthService){}
 async tx<T>(work:(repo:AuthRepository)=>Promise<T>){return this.auth.repo.db.transaction(tx=>work(new AuthRepository(tx)));}
 async now(repo:AuthRepository){return examInstant((await rows<{now:string}>(repo,sql`select clock_timestamp() as now`))[0]!.now);}
 async gate(repo:AuthRepository,context:Context,unit:string,examId:string,student=true,start=false){
  // Lock order: exam(shared), user/shared, unit/membership/shared, session/shared,
  // participant(start=exclusive, otherwise shared), then attempt(exclusive).
  const exam=(await rows<Exam>(repo,sql`select * from exams where id=${examId} and unit_id=${unit} for share`))[0];if(!exam)throw forbidden();
  const user=(await rows<{id:string;role:string;active:boolean;must_change_password:boolean}>(repo,sql`select id,role,active,must_change_password from auth_users where id=${context.user!.id} for share`))[0];if(!user?.active||user.must_change_password||(student&&user.role!=='STUDENT'))throw forbidden();
  if(!(await rows(repo,sql`select id from education_units where id=${unit} and active for share`)).length)throw forbidden();
  if(user.role!=='SUPER_ADMIN'&&!(await rows(repo,sql`select user_id from auth_memberships where user_id=${user.id} and unit_id=${unit} and active for share`)).length)throw forbidden();
  if(!(await rows(repo,sql`select token_hash from auth_sessions where token_hash=${context.session.tokenHash} and user_id=${user.id} and expires_at>clock_timestamp() for share`)).length)throw new EngineFault(401,'UNAUTHENTICATED','Sesi berakhir. Login kembali dengan akun yang sama.');
  if(student&&!(await rows(repo,sql`select user_id from exam_participants where exam_id=${examId} and user_id=${user.id} ${start?sql`for update`:sql`for share`}`)).length)throw forbidden();
  return exam;
 }
 async load(repo:AuthRepository,id:string,skip=false){return (await rows<Attempt>(repo,sql`select * from exam_attempts where id=${id} for update ${skip?sql`skip locked`:sql``}`))[0];}
 async boundary(repo:AuthRepository,e:Exam,a:Attempt){if(['SUBMITTED','CANCELLED'].includes(a.status))return;const now=await this.now(repo);if(e.status!=='PUBLISHED')await this.finish(repo,e,a,'CANCELLED',now);else if(Date.parse(a.deadline_at)<=Date.parse(now))await this.finish(repo,e,a,'DEADLINE',now);}
 async finish(repo:AuthRepository,e:Exam,a:Attempt,reason:'MANUAL'|'DEADLINE'|'CANCELLED',now:string){if(['SUBMITTED','CANCELLED'].includes(a.status))return;
  const records=await rows<{value:unknown}>(repo,sql`select value from exam_responses where attempt_id=${a.id}`);const answered=records.filter(r=>hasResponse(r.value)).length;
  const name=(await rows<{display_name:string}>(repo,sql`select display_name from auth_users where id=${a.user_id}`))[0]!.display_name;const receipt={id:randomUUID(),status:reason==='CANCELLED'?'CANCELLED' as const:'SUBMITTED' as const,reason,submitted_at:now,answered,unanswered:a.question_order.length-answered,total:a.question_order.length,student_name:name,exam_title:e.title};
  await repo.db.execute(sql`update exam_attempts set status=${receipt.status},submitted_at=${now},reason=${reason},receipt_id=${receipt.id},receipt=${JSON.stringify(receipt)}::jsonb,updated_at=${now} where id=${a.id}`);a.status=receipt.status;a.receipt=receipt;
 }
 async metadata(repo:AuthRepository,e:Exam,a:Attempt){return {id:a.id,exam_id:e.id,unit_id:e.unit_id,user_id:a.user_id,title:e.title,status:a.status,started_at:examInstant(a.started_at),deadline_at:examInstant(a.deadline_at),server_now:await this.now(repo),violation_count:a.violation_count,cycle_count:a.cycle_count,violation_policy:e.config.violationPolicy,violation_limit:e.config.violationLimit,questions:[],responses:[],accepted_mutation_ids:[],receipt:a.receipt};}
 async view(repo:AuthRepository,e:Exam,a:Attempt){const meta=await this.metadata(repo,e,a);if(a.status!=='IN_PROGRESS')return engineState.parse(meta);
  const snapshots=await rows<{id:string;content:QuestionInput;has_image:boolean}>(repo,sql`select q.id,q.content,exists(select 1 from exam_snapshot_images i where i.snapshot_id=q.id) as has_image from exam_question_snapshots q where q.exam_id=${e.id}`);const byId=new Map(snapshots.map(q=>[q.id,q]));
  // Explicit student projection. Never spread snapshot.content into a response.
  const questions=a.question_order.map((order,i)=>{const q=byId.get(order.id);if(!q)throw new Error('Snapshot invariant');return {id:q.id,position:i+1,type:q.content.type,prompt:q.content.prompt,direction:q.content.direction,options:order.options.map(id=>{const option=q.content.options.find(o=>o.id===id);if(!option)throw new Error('Option invariant');return {id:option.id,text:option.text};}),weight:q.content.weight,has_image:q.has_image};});
  const responses=await this.responses(repo,a.id);return engineState.parse({...meta,questions,responses});
 }
 async responses(repo:AuthRepository,id:string){return (await rows<StudentResponse>(repo,sql`select snapshot_id,value as answer,doubtful as is_doubtful,revision,updated_at from exam_responses where attempt_id=${id}`)).map(r=>({...r,updated_at:examInstant(r.updated_at)}));}
 async withAttempt<T>(context:Context,unit:string,id:string,work:(repo:AuthRepository,e:Exam,a:Attempt)=>Promise<T>){return this.tx(async repo=>{const reference=(await rows<{exam_id:string}>(repo,sql`select exam_id from exam_attempts where id=${id} and user_id=${context.user!.id}`))[0];if(!reference)throw forbidden();const e=await this.gate(repo,context,unit,reference.exam_id);const a=await this.load(repo,id);if(!a||a.user_id!==context.user!.id)throw forbidden();await this.boundary(repo,e,a);return work(repo,e,a);});}
 async start(context:Context,unit:string,id:string,token?:string){return this.tx(async repo=>{
  const e=await this.gate(repo,context,unit,id,true,true);const existing=(await rows<{id:string}>(repo,sql`select id from exam_attempts where exam_id=${id} and user_id=${context.user!.id}`))[0];
  if(existing){const a=(await this.load(repo,existing.id))!;await this.boundary(repo,e,a);return {state:await this.view(repo,e,a)};}
  const now=await this.now(repo);if(e.status!=='PUBLISHED'||Date.parse(e.starts_at)>Date.parse(now)||Date.parse(e.ends_at)<=Date.parse(now))throw new EngineFault(403,'EXAM_UNAVAILABLE','Ujian belum atau tidak lagi tersedia.');
  if(e.config.tokenRequired){
   const limiter=(await rows<{failures:number;window_end:string}>(repo,sql`select failures,window_end from exam_token_attempts where exam_id=${id} and user_id=${context.user!.id}`))[0];
   if(limiter&&Date.parse(limiter.window_end)>Date.parse(now)&&limiter.failures>=5)return {failure:{status:429,code:'TOKEN_COOLDOWN',message:'Lima token salah. Tunggu lima menit sebelum mencoba lagi.'}};
   if(!token||!e.token_hash||!compareExamToken(token,e.token_hash)){
    await repo.db.execute(sql`insert into exam_token_attempts(exam_id,user_id,failures,window_end) values(${id},${context.user!.id},1,clock_timestamp()+interval '5 minutes') on conflict(exam_id,user_id) do update set failures=case when exam_token_attempts.window_end<=clock_timestamp() then 1 else exam_token_attempts.failures+1 end,window_end=case when exam_token_attempts.window_end<=clock_timestamp() then clock_timestamp()+interval '5 minutes' else exam_token_attempts.window_end end`);
    return {failure:{status:403,code:'TOKEN_INVALID',message:'Token tidak valid.'}};
   }
  }
  const snapshots=await rows<{id:string;content:QuestionInput}>(repo,sql`select id,content from exam_question_snapshots where exam_id=${id} order by position`);if(!snapshots.length)throw new Error('Published exam without snapshots');const questionOrder=(e.config.shuffleQuestions?shuffled(snapshots):snapshots).map(q=>({id:q.id,options:(e.config.shuffleOptions&&['MULTIPLE_CHOICE','MULTIPLE_RESPONSE'].includes(q.content.type)?shuffled(q.content.options):q.content.options).map(o=>o.id)}));
  const deadline=new Date(Math.min(Date.parse(now)+e.duration_minutes*60000,Date.parse(e.ends_at))).toISOString();const a=(await rows<Attempt>(repo,sql`insert into exam_attempts(exam_id,user_id,started_at,deadline_at,question_order) values(${id},${context.user!.id},${now},${deadline},${JSON.stringify(questionOrder)}::jsonb) returning *`))[0]!;return {state:await this.view(repo,e,a)};
 });}
 async resume(context:Context,unit:string,id:string){return this.withAttempt(context,unit,id,(repo,e,a)=>this.view(repo,e,a));}
 async mutations(repo:AuthRepository,e:Exam,a:Attempt,changes:AnswerMutation[]){if(!changes.length)return {responses:[],accepted:[]};
  const ids=changes.map(c=>c.snapshot_id),mutationIds=changes.map(c=>c.mutation_id);
  const snapshots=await rows<{id:string;content:QuestionInput}>(repo,sql`select id,content from exam_question_snapshots where exam_id=${e.id} and id in (${sql.join(ids.map(id=>sql`${id}`),sql`,`)})`);const byId=new Map(snapshots.map(q=>[q.id,q]));
  const persisted=await rows<{mutation_id:string;digest:string;result:StudentResponse}>(repo,sql`select mutation_id,digest,result from exam_mutations where attempt_id=${a.id} and mutation_id in (${sql.join(mutationIds.map(id=>sql`${id}`),sql`,`)})`);const existing=new Map(persisted.map(m=>[m.mutation_id,m]));
  const values=await this.responses(repo,a.id);const current=new Map(values.map(v=>[v.snapshot_id,v]));const conflicts=[];
  for(const change of changes){const q=byId.get(change.snapshot_id);if(!q||!a.question_order.some(o=>o.id===q.id))throw new EngineFault(400,'ANSWER_INVALID','Soal tidak termasuk attempt.');validateResponse(q.content,change.answer);const old=existing.get(change.mutation_id);if(old){if(old.digest!==digest(change))throw new EngineFault(409,'MUTATION_REUSED','Mutation ID telah dipakai untuk payload berbeda.');continue;}const revision=current.get(change.snapshot_id)?.revision??0;if(revision!==change.expected_revision)conflicts.push({snapshot_id:change.snapshot_id,revision});}
  if(conflicts.length)throw new EngineFault(409,'REVISION_CONFLICT','Jawaban lebih baru dari perangkat lain. Muat state server lalu pilih ulang bila perlu.',conflicts);
  const result:StudentResponse[]=[];
  for(const change of changes){const old=existing.get(change.mutation_id);if(old){const latest=current.get(change.snapshot_id);result.push(latest??old.result);continue;}
   // clock is acquired after attempt lock and checked again immediately before each write.
   if(Date.parse(await this.now(repo))>=Date.parse(a.deadline_at))throw new EngineFault(409,'DEADLINE_REACHED','Waktu habis. Muat state server untuk konfirmasi pengumpulan.');
   const value=(await rows<StudentResponse>(repo,sql`insert into exam_responses(attempt_id,exam_id,snapshot_id,value,doubtful,revision) select ${a.id},${e.id},${change.snapshot_id},${JSON.stringify(change.answer)}::jsonb,${change.is_doubtful},${change.expected_revision+1} where clock_timestamp()<${a.deadline_at}::timestamptz on conflict(attempt_id,snapshot_id) do update set value=excluded.value,doubtful=excluded.doubtful,revision=excluded.revision,updated_at=clock_timestamp() where exam_responses.revision=${change.expected_revision} and clock_timestamp()<${a.deadline_at}::timestamptz returning snapshot_id,value as answer,doubtful as is_doubtful,revision,updated_at`))[0];if(!value){if(Date.parse(await this.now(repo))>=Date.parse(a.deadline_at))throw new EngineFault(409,'DEADLINE_REACHED','Waktu habis. Muat state server untuk konfirmasi pengumpulan.');throw new EngineFault(409,'REVISION_CONFLICT','Revision berubah. Muat ulang jawaban.');}value.updated_at=examInstant(value.updated_at);result.push(value);
   await repo.db.execute(sql`insert into exam_mutations(attempt_id,mutation_id,digest,result) values(${a.id},${change.mutation_id},${digest(change)},${JSON.stringify(value)}::jsonb)`);
  }return {responses:result,accepted:mutationIds};
 }
 async save(context:Context,unit:string,id:string,changes:AnswerMutation[],submit=false){return this.withAttempt(context,unit,id,async(repo,e,a)=>{
  if(a.status!=='IN_PROGRESS')return engineState.parse(await this.metadata(repo,e,a));
  const result=await this.mutations(repo,e,a,changes);await this.boundary(repo,e,a);if(submit&&a.status==='IN_PROGRESS')await this.finish(repo,e,a,'MANUAL',await this.now(repo));
  return engineState.parse({...await this.metadata(repo,e,a),responses:result.responses,accepted_mutation_ids:result.accepted});
 }).catch(async error=>{
  if(error instanceof EngineFault&&error.code==='DEADLINE_REACHED'){
   // The failed batch is fully rolled back first. Finalization then commits in its
   // own bounded transaction before the rejection escapes; no worker/browser needed.
   await this.tx(async repo=>{const ref=(await rows<{exam_id:string}>(repo,sql`select exam_id from exam_attempts where id=${id}`))[0];if(!ref)return;
    const e=(await rows<Exam>(repo,sql`select * from exams where id=${ref.exam_id} for share`))[0];if(!e)return;const a=await this.load(repo,id);if(a)await this.boundary(repo,e,a);});
  }
  throw error;
 });}
 async image(context:Context,unit:string,id:string,snapshot:string){return this.withAttempt(context,unit,id,async(repo,e,a)=>{
  if(a.status!=='IN_PROGRESS'||!a.question_order.some(q=>q.id===snapshot))return null;
  const data=(await repo.db.execute(sql`select i.data,i.mime from exam_snapshot_images i join exam_question_snapshots q on q.id=i.snapshot_id where q.id=${snapshot} and q.exam_id=${e.id}`)).rows[0];return data?data as {data:Buffer;mime:string}:null;
 });}
 async violation(context:Context,unit:string,id:string,eventId:string,type:string){return this.withAttempt(context,unit,id,async(repo,e,a)=>{
  if(a.status!=='IN_PROGRESS'||e.config.violationPolicy==='DISABLED')return this.metadata(repo,e,a);
  const old=(await rows<{type:string}>(repo,sql`select type from exam_violation_events where attempt_id=${id} and event_id=${eventId}`))[0];if(old){if(old.type!==type)throw new EngineFault(409,'EVENT_REUSED','Event ID sudah digunakan.');return this.metadata(repo,e,a);}
  const now=await this.now(repo);if(a.last_violation_at&&Date.parse(now)-Date.parse(a.last_violation_at)<3000)return this.metadata(repo,e,a);
  const cycle=a.cycle_count+1,total=a.violation_count+1,locked=e.config.violationPolicy==='LOCK_AFTER_LIMIT'&&cycle>=e.config.violationLimit;
  await repo.db.execute(sql`insert into exam_violation_events(attempt_id,event_id,type,actor_id) values(${id},${eventId},${type},${a.user_id})`);await repo.db.execute(sql`update exam_attempts set violation_count=${total},cycle_count=${cycle},last_violation_at=${now},status=${locked?'LOCKED':'IN_PROGRESS'},locked_at=${locked?now:null},updated_at=${now} where id=${id}`);
  a.violation_count=total;a.cycle_count=cycle;a.last_violation_at=now;a.status=locked?'LOCKED':'IN_PROGRESS';return this.metadata(repo,e,a);
 });}
 async operator(context:Context,unit:string,examId:string){return this.tx(async repo=>{await this.gate(repo,context,unit,examId,false);await new ExamService(this.auth).exam(repo,context.user!,unit,examId);return {items:await rows(repo,sql`select a.id,a.user_id,u.display_name,a.status,a.violation_count,a.cycle_count,a.started_at,a.deadline_at,a.submitted_at,a.reason from exam_attempts a join auth_users u on u.id=a.user_id where a.exam_id=${examId} order by u.display_name,a.id`)};});}
 async unlock(context:Context,unit:string,examId:string,id:string,reason:string){return this.tx(async repo=>{const e=await this.gate(repo,context,unit,examId,false);await new ExamService(this.auth).exam(repo,context.user!,unit,examId);const a=await this.load(repo,id);if(!a||a.exam_id!==examId)throw forbidden();await this.boundary(repo,e,a);if(a.status!=='LOCKED')return {unlocked:false,status:a.status,message:'Hanya attempt LOCKED yang masih dalam waktu dapat dibuka.'};const now=await this.now(repo);
  const changed=await rows(repo,sql`update exam_attempts set status='IN_PROGRESS',cycle_count=0,locked_at=null,unlock_reason=${reason},unlocked_by=${context.user!.id},updated_at=${now} where id=${id} and deadline_at>clock_timestamp() returning id`);if(!changed.length){await this.boundary(repo,e,a);return {unlocked:false,status:a.status,message:'Deadline telah berakhir.'};}await repo.db.execute(sql`insert into exam_violation_events(attempt_id,event_id,type,actor_id,reason) values(${id},${randomUUID()},'UNLOCK',${context.user!.id},${reason})`);await repo.audit({actorId:context.user!.id,unitId:unit,event:'ATTEMPT_UNLOCKED',outcome:'SUCCESS',sourceIp:'server',requestId:randomUUID()});return {unlocked:true,status:'IN_PROGRESS',message:'Attempt dibuka. Deadline dan jawaban tetap.'};});}
 async sweep(limit=30){const due=await rows<{id:string;exam_id:string}>(this.auth.repo,sql`select a.id,a.exam_id from exam_attempts a join exams e on e.id=a.exam_id where a.status in ('IN_PROGRESS','LOCKED') and (a.deadline_at<=clock_timestamp() or e.status<>'PUBLISHED') order by a.deadline_at limit ${limit}`);let finalized=0;
  for(const row of due)await this.tx(async repo=>{const e=(await rows<Exam>(repo,sql`select * from exams where id=${row.exam_id} for share`))[0];if(!e)return;const a=await this.load(repo,row.id,true);if(!a)return;await this.boundary(repo,e,a);if(['SUBMITTED','CANCELLED'].includes(a.status))finalized++;});return finalized;
 }
 async lobby(context:Context,unit:string){const user=this.auth.requireUser(context);if(user.role!=='STUDENT')throw forbidden();await this.auth.requireUnit(user,unit);const now=await this.now(this.auth.repo);
  const data=await rows<{id:string;title:string;subject_name:string;class_name:string;starts_at:string;ends_at:string;duration_minutes:number;question_count:number;instructions:string;token_required:boolean;attempt_id:string|null;attempt_status:string|null}>(this.auth.repo,sql`select e.id,e.title,e.context->>'subject_name' as subject_name,p.identity->>'class_name' as class_name,e.starts_at,e.ends_at,e.duration_minutes,e.instructions,(e.config->>'tokenRequired')::boolean as token_required,(select count(*)::int from exam_question_snapshots q where q.exam_id=e.id) as question_count,a.id as attempt_id,a.status as attempt_status from exam_participants p join exams e on e.id=p.exam_id left join exam_attempts a on a.exam_id=e.id and a.user_id=p.user_id where p.user_id=${user.id} and e.unit_id=${unit} and (e.status='PUBLISHED' or a.id is not null) order by e.starts_at`);
  return {items:data.map(e=>({...e,starts_at:examInstant(e.starts_at),ends_at:examInstant(e.ends_at),server_now:now,can_start:e.attempt_id===null&&Date.parse(e.starts_at)<=Date.parse(now)&&Date.parse(e.ends_at)>Date.parse(now)}))};
 }
}
