import {randomUUID,randomBytes} from 'node:crypto';
import sharp from 'sharp';
import {sql} from 'drizzle-orm';
import {AuthService} from '../src/modules/auth/auth.service.js';
import {AcademicService} from '../src/modules/academic/academic.service.js';
import {QuestionService} from '../src/modules/questions/questions.service.js';
import {ExamService} from '../src/modules/exams/exams.service.js';
import {questionInput,examInput} from '@kanzus/shared';
import {createTestDatabase} from './test-database.js';
export async function engineFixture(participants=3,questionCount=5,scoreVisibility:'HIDDEN'|'MANUAL_RELEASE'='HIDDEN'){
 const f=await createTestDatabase();try{
 const auth=new AuthService(f.repo,f.env),academic=new AcademicService(auth),qs=new QuestionService(auth),es=new ExamService(auth),actor=f.accounts.super!,unit=f.unitA.id,meta={sourceIp:'127.0.0.1',requestId:'engine-synthetic-fixture'};
 const create=async(kind:'years'|'semesters'|'classes'|'subjects'|'placements'|'assignments',value:unknown)=>String((await academic.save(actor,unit,kind,value,meta)).id);
 const year=await create('years',{name:'2026/2027',start_date:'2026-07-01',end_date:'2027-06-30',active:true}),semester=await create('semesters',{year_id:year,name:'GANJIL',start_date:'2026-07-01',end_date:'2026-12-31',active:true}),cls=await create('classes',{year_id:year,name:'VII A',grade:'VII',active:true}),subject=await create('subjects',{code:'MAT',name:'Matematika',active:true});
 await create('assignments',{teacher_id:f.accounts.teachera!.id,year_id:year,semester_id:semester,class_id:cls,subject_id:subject,active:true});
 const students=[f.accounts.studenta!];for(let i=1;i<participants;i++){const user=await f.repo.insertUser({username:`engine-student-${String(i).padStart(3,'0')}`,displayName:`Siswa Sintetis ${i}`,passwordHash:f.accounts.studenta!.passwordHash,role:'STUDENT',mustChangePassword:false});await f.repo.replaceMemberships(user.id,[{unitId:unit,nis:`ENG-${i}`,assignments:[]}]);students.push(user);}
 for(const student of students)await create('placements',{user_id:student.id,year_id:year,class_id:cls,active:true});
 const bank=(await qs.saveBank(f.accounts.teachera!,unit,{year_id:year,semester_id:semester,subject_id:subject,class_id:cls,title:'Bank Engine'},meta)).id;
 const kinds=['MULTIPLE_CHOICE','MULTIPLE_RESPONSE','TRUE_FALSE','SHORT_ANSWER','ESSAY']as const,questions=[];
 for(let i=0;i<questionCount;i++){const type=kinds[i%5]!,options=['Benar','Salah','Tiga','Empat'].slice(0,type==='TRUE_FALSE'?2:4).map(text=>({id:randomUUID(),text}));const content=questionInput.parse({type,prompt:`${i+1}. اختر الإجابة\nSoal sintetis ${type}`,direction:'auto',options:['MULTIPLE_CHOICE','MULTIPLE_RESPONSE','TRUE_FALSE'].includes(type)?options:[],correct_ids:type==='MULTIPLE_RESPONSE'?options.slice(0,2).map(o=>o.id):['MULTIPLE_CHOICE','TRUE_FALSE'].includes(type)?[options[0]!.id]:[],answers:type==='SHORT_ANSWER'?['KUNCI_RAHASIA_ISIAN']:[],rubric:type==='ESSAY'?'RUBRIK_RAHASIA':'',explanation:'PEMBAHASAN_RAHASIA'});const id=(await qs.saveQuestion(f.accounts.teachera!,unit,bank,content,meta)).id;questions.push(id);if(i%10===0)await qs.setImage(f.accounts.teachera!,unit,bank,id,(await sharp(randomBytes(320*180*3),{raw:{width:320,height:180,channels:3}}).webp({quality:70}).toBuffer()).toString('base64'),meta);}
 await qs.status(f.accounts.teachera!,unit,bank,'READY',meta);
 const input=examInput.parse({year_id:year,semester_id:semester,subject_id:subject,class_ids:[cls],participant_ids:students.map(s=>s.id),title:'Ujian Engine Sintetis',instructions:'Baca soal dan simpan jawaban.',starts_at:new Date(Date.now()+60000).toISOString(),ends_at:new Date(Date.now()+1200000).toISOString(),duration_minutes:15,config:{scoreVisibility}});
 const exam=(await es.save(f.accounts.teachera!,unit,input,meta)).id;await es.select(f.accounts.teachera!,unit,exam,questions,meta);const token=(await es.token(f.accounts.teachera!,unit,exam,meta)).token;await es.publish(f.accounts.teachera!,unit,exam,meta);
 // Only disposable fixture clock context is opened; production lifecycle remains immutable.
 await f.database.db.execute(sql`update exams set starts_at=clock_timestamp()-interval '1 minute' where id=${exam}`);
 return {...f,auth,academic,qs,es,unit,year,semester,cls,subject,students,exam,bank,token};
 }catch(error){await f.close();throw error;}
}
