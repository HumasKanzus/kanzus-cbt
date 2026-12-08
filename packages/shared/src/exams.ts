import {z} from 'zod';
const uniqueIds=z.array(z.uuid()).max(1000).refine(x=>new Set(x).size===x.length,'ID tidak boleh duplikat.');
export const examConfig=z.strictObject({shuffleQuestions:z.boolean().default(true),shuffleOptions:z.boolean().default(true),tokenRequired:z.boolean().default(true),scoreVisibility:z.enum(['HIDDEN','MANUAL_RELEASE']).default('HIDDEN'),violationPolicy:z.enum(['DISABLED','WARN_ONLY','LOCK_AFTER_LIMIT']).default('LOCK_AFTER_LIMIT'),violationLimit:z.number().int().min(1).max(100).default(3)});
export const examInput=z.strictObject({year_id:z.uuid(),semester_id:z.uuid(),subject_id:z.uuid(),title:z.string().trim().min(1).max(200),description:z.string().max(4000).default(''),instructions:z.string().max(12000).default(''),class_ids:uniqueIds.default([]),participant_ids:uniqueIds.default([]),starts_at:z.iso.datetime({offset:true}).nullable().default(null),ends_at:z.iso.datetime({offset:true}).nullable().default(null),duration_minutes:z.number().int().positive().max(1440).default(60),config:examConfig.default(()=>examConfig.parse({}))});
export const examSelection=z.strictObject({question_ids:uniqueIds});
export const examStatus=z.enum(['DRAFT','PUBLISHED','CANCELLED','ARCHIVED']);
export type ExamInput=z.infer<typeof examInput>;
export function scheduleErrors(input:Pick<ExamInput,'starts_at'|'ends_at'|'duration_minutes'>,now=Date.now()){
 const errors:string[]=[];const start=input.starts_at?Date.parse(input.starts_at):NaN,end=input.ends_at?Date.parse(input.ends_at):NaN;
 if(!Number.isFinite(start)||!Number.isFinite(end))errors.push('Lengkapi jadwal mulai dan selesai.');
 else {if(start>=end)errors.push('Mulai harus sebelum selesai.');if(input.duration_minutes*60000>end-start)errors.push('Durasi melebihi jendela jadwal.');if(end<=now)errors.push('Jadwal sudah berakhir.');}return errors;
}
export const examSchema=examInput.extend({id:z.uuid(),unit_id:z.uuid(),owner_id:z.uuid(),owner_name:z.string(),status:examStatus,created_at:z.string(),updated_at:z.string(),published_at:z.string().nullable(),context:z.record(z.string(),z.unknown()).nullable(),token_available:z.boolean(),question_count:z.number(),participant_count:z.number(),total_weight:z.number(),server_now:z.string(),schedule_status:z.enum(['NOT_STARTED','IN_WINDOW','ENDED','UNSCHEDULED'])});
export const examListSchema=z.object({items:z.array(examSchema)});
export const examRosterSchema=z.object({items:z.array(z.object({id:z.uuid(),display_name:z.string(),nis:z.string().nullable(),class_id:z.uuid(),class_name:z.string(),eligible:z.boolean(),reason:z.string()}))});
export const studentExamSchema=z.object({id:z.uuid(),title:z.string(),subject_name:z.string(),class_name:z.string(),starts_at:z.string(),ends_at:z.string(),duration_minutes:z.number(),question_count:z.number(),instructions:z.string(),schedule_status:z.enum(['NOT_STARTED','IN_WINDOW','ENDED']),server_now:z.string()});
export const studentExamsSchema=z.object({items:z.array(studentExamSchema)});
// Jakarta has no DST. Browser timezone never changes the operator's intended UTC+7 input.
export const jakartaToUTC=(value:string)=>value?new Date(`${value}:00+07:00`).toISOString():null;
export const utcToJakarta=(value:string|null)=>value?new Date(Date.parse(value)+7*3600000).toISOString().slice(0,16):'';
export const examDetailSchema=z.object({exam:examSchema,classes:z.array(z.object({id:z.uuid(),name:z.string()})),participants:z.array(z.object({user_id:z.uuid(),class_id:z.uuid(),identity:z.object({display_name:z.string(),nis:z.string().nullable(),class_name:z.string()})})),questions:z.array(z.object({id:z.uuid(),source_id:z.uuid(),position:z.number(),content:z.lazy(()=>questionContent),image_id:z.uuid().nullable(),bank_id:z.uuid().optional()})),warnings:z.array(z.string())});
import {questionInput as questionContent,bankSchema} from './questions.js';
export const examBanksSchema=z.object({items:z.array(bankSchema.extend({allowed_class_ids:z.array(z.uuid())}))});
