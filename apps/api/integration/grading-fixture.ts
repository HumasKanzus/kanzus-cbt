import {randomUUID} from 'node:crypto';
import {sql} from 'drizzle-orm';
import type {QuestionInput} from '@kanzus/shared';
import {engineFixture} from './engine-fixture.js';
/** Synthetic terminal data only, created inside the existing guarded disposable schema. */
export async function gradingFixture(participants=8,questions=5,submitted=5,visibility:'HIDDEN'|'MANUAL_RELEASE'='MANUAL_RELEASE'){
 const f=await engineFixture(participants,questions,visibility);try{
 const snapshots=(await f.database.pool.query<{id:string;content:QuestionInput}>('select id,content from exam_question_snapshots where exam_id=$1 order by position',[f.exam])).rows;
 const attempts:string[]=Array.from({length:submitted},()=>randomUUID());const order=snapshots.map(q=>({id:q.id,options:q.content.options.map(o=>o.id)}));const time=new Date().toISOString();
 const attemptRows=attempts.map((id,i)=>{const reason=i===1?'DEADLINE':'MANUAL',receipt={id:randomUUID(),status:'SUBMITTED',reason,submitted_at:time,answered:i<3?questions:questions-questions/5,unanswered:i<3?0:questions/5,total:questions,student_name:f.students[i]!.displayName,exam_title:'Ujian Engine Sintetis'};return sql`(${id},${f.exam},${f.students[i]!.id},'SUBMITTED',clock_timestamp()-interval '10 minutes',clock_timestamp()-interval '1 minute',clock_timestamp(),${reason},${receipt.id},${JSON.stringify(receipt)}::jsonb,${JSON.stringify(order)}::jsonb)`;});
 if(attemptRows.length)await f.database.db.execute(sql`insert into exam_attempts(id,exam_id,user_id,status,started_at,deadline_at,submitted_at,reason,receipt_id,receipt,question_order) values ${sql.join(attemptRows,sql`,`)}`);
 const responses=attempts.flatMap((attempt,i)=>snapshots.map(q=>{const value=q.content.type==='ESSAY'?(i<3?'Uraian العربية\nJawaban sintetis':null):q.content.type==='SHORT_ANSWER'?q.content.answers[0]:q.content.type==='MULTIPLE_RESPONSE'?[...q.content.correct_ids].reverse():q.content.correct_ids[0];return sql`(${attempt},${f.exam},${q.id},${JSON.stringify(value)}::jsonb,${i===1},1)`;}));
 for(let i=0;i<responses.length;i+=400)await f.database.db.execute(sql`insert into exam_responses(attempt_id,exam_id,snapshot_id,value,doubtful,revision) values ${sql.join(responses.slice(i,i+400),sql`,`)}`);
 return {...f,attempts,snapshots};
 }catch(e){await f.close();throw e;}
}
