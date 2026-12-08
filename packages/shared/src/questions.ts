import { z } from 'zod';
export const questionTypes=['MULTIPLE_CHOICE','MULTIPLE_RESPONSE','TRUE_FALSE','SHORT_ANSWER','ESSAY'] as const;
export const bankStatus=z.enum(['DRAFT','READY','ARCHIVED']);
export const bankInput=z.strictObject({year_id:z.uuid(),semester_id:z.uuid(),subject_id:z.uuid(),class_id:z.uuid(),title:z.string().trim().min(1).max(200),description:z.string().max(4000).default('')});
const option=z.strictObject({id:z.uuid(),text:z.string().trim().min(1).max(4000)});
export const questionInput=z.strictObject({
 type:z.enum(questionTypes),prompt:z.string().trim().min(1).max(20000),direction:z.enum(['auto','ltr','rtl']).default('auto'),
 options:z.array(option).max(6).default([]),correct_ids:z.array(z.uuid()).max(6).default([]),answers:z.array(z.string().trim().min(1).max(1000)).max(20).default([]),
 weight:z.number().positive().max(10000).multipleOf(0.001).default(1),explanation:z.string().max(10000).default(''),rubric:z.string().max(10000).default(''),status:z.enum(['ACTIVE','ARCHIVED']).default('ACTIVE'),
}).superRefine((q,ctx)=>{
 const fail=(message:string)=>ctx.addIssue({code:'custom',message});
 const choice=['MULTIPLE_CHOICE','MULTIPLE_RESPONSE','TRUE_FALSE'].includes(q.type);
 const ids=new Set(q.options.map(o=>o.id));
 if(ids.size!==q.options.length||new Set(q.correct_ids).size!==q.correct_ids.length)fail('ID opsi/kunci harus unik.');
 if(choice){
  if(q.options.length<2||q.options.length>6)fail('Gunakan 2–6 opsi.');
  if(q.correct_ids.some(id=>!ids.has(id)))fail('Kunci harus merujuk ID opsi.');
  if(q.type==='MULTIPLE_RESPONSE'?q.correct_ids.length<2:q.correct_ids.length!==1)fail('Jumlah kunci tidak sesuai tipe soal.');
  if(q.type==='TRUE_FALSE'&&(q.options.length!==2||q.options[0]?.text!=='Benar'||q.options[1]?.text!=='Salah'))fail('Benar/Salah harus memakai dua opsi tetap.');
  if(q.answers.length||q.rubric)fail('Alternatif isian/pedoman hanya untuk tipe terkait.');
 }else{
  if(q.options.length||q.correct_ids.length)fail('Tipe ini tidak memakai opsi/kunci opsi.');
  if(q.type==='SHORT_ANSWER'&&(!q.answers.length||q.rubric))fail('Isian memerlukan alternatif jawaban, tanpa pedoman esai.');
  if(q.type==='ESSAY'&&q.answers.length)fail('Esai memakai pedoman, bukan kunci objektif.');
 }
});
export type QuestionInput=z.infer<typeof questionInput>;
export type BankInput=z.infer<typeof bankInput>;
export const bankSchema=bankInput.extend({id:z.uuid(),unit_id:z.uuid(),owner_id:z.uuid(),owner_name:z.string(),year_name:z.string(),semester_name:z.string(),subject_name:z.string(),class_name:z.string(),status:bankStatus,created_at:z.string(),updated_at:z.string(),question_count:z.number(),total_weight:z.number()});
export const questionSchema=z.object({id:z.uuid(),bank_id:z.uuid(),position:z.number().int(),content:questionInput,image_id:z.uuid().nullable(),created_at:z.string(),updated_at:z.string()});
export const bankDetailSchema=z.object({bank:bankSchema,questions:z.array(questionSchema)});
export const bankListSchema=z.object({items:z.array(bankSchema)});
export const questionImportSchema=z.strictObject({file:z.string().min(1).max(710000)});
export const questionImportPreviewSchema=z.object({valid:z.boolean(),rows:z.array(z.object({row:z.number(),content:questionInput})),errors:z.array(z.object({row:z.number(),message:z.string()}))});
export type Bank=z.infer<typeof bankSchema>;
export type Question=z.infer<typeof questionSchema>;
