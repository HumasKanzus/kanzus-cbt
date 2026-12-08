import ExcelJS from 'exceljs';
import { randomUUID } from 'node:crypto';
import { questionInput, questionImportSchema, type QuestionInput } from '@kanzus/shared';
import { inspectXlsx } from '../academic/academic.excel.js';
import { invalid } from '../academic/academic.service.js';
import type { UserRow } from '../auth/auth.repository.js';
import type { RequestMeta } from '../auth/auth.service.js';
import type { QuestionService } from './questions.service.js';
export const questionHeaders=['TIPE','PERTANYAAN','OPSI_A','OPSI_B','OPSI_C','OPSI_D','OPSI_E','OPSI_F','KUNCI','BOBOT','PEMBAHASAN','PEDOMAN'];
export async function questionTemplate(){
 const w=new ExcelJS.Workbook();const s=w.addWorksheet('Soal');s.addRow(questionHeaders);s.getRow(1).font={bold:true};
 s.addRow(['MULTIPLE_CHOICE','2 + 2 = …','3','4','','','','','B','1','Empat.','']);
 s.addRow(['MULTIPLE_RESPONSE','Pilih bilangan genap','2','3','4','','','','A,C','1','','']);
 s.addRow(['TRUE_FALSE','Bumi mengelilingi matahari','','','','','','','BENAR','1','','']);
 s.addRow(['SHORT_ANSWER','Ibu kota Indonesia','','','','','','','Jakarta || DKI Jakarta','1','','']);
 s.addRow(['ESSAY','Jelaskan manfaat belajar.','','','','','','','','2','','Kejelasan dan contoh.']);
 s.columns=questionHeaders.map(()=>({width:24,style:{numFmt:'@'}}));return Buffer.from(await w.xlsx.writeBuffer());
}
export async function parseQuestions(file:string){
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(file))throw invalid('File base64 tidak valid.');
 const bytes=Buffer.from(file,'base64');inspectXlsx(bytes);const w=new ExcelJS.Workbook();
 try{await w.xlsx.load(bytes as unknown as Parameters<typeof w.xlsx.load>[0]);}catch{throw invalid('File Excel tidak dapat dibaca.');}
 if(w.worksheets.length!==1)throw invalid('Gunakan satu sheet.');const s=w.worksheets[0]!;
 if(s.rowCount>251||s.columnCount>12)throw invalid('Maksimum 250 soal, 12 kolom sesuai template.');
 if(questionHeaders.some((h,i)=>s.getRow(1).getCell(i+1).value!==h))throw invalid('Header tidak sesuai template.');
 const rows:Array<{row:number;content:QuestionInput}>=[];const errors:Array<{row:number;message:string}>=[];
 for(let row=2;row<=s.rowCount;row++){
  const values=questionHeaders.map((_,i)=>s.getRow(row).getCell(i+1).value);
  if(values.every(v=>v===null||v===''))continue;
  if(values.some((v,i)=>v!==null&&typeof v!=='string'&&!(i===9&&typeof v==='number'))){errors.push({row,message:'Gunakan teks biasa; formula, rich text dan objek sel ditolak.'});continue;}
  const v=values.map(v=>String(v??''));const type=v[0]!.trim();const optionValues=v.slice(2,8);const key=v[8]!.trim();
  const choice=type==='MULTIPLE_CHOICE'||type==='MULTIPLE_RESPONSE';
  const options=type==='TRUE_FALSE'?[{id:randomUUID(),text:'Benar'},{id:randomUUID(),text:'Salah'}]:choice?optionValues.map((text,i)=>({id:randomUUID(),text,letter:'ABCDEF'[i]!})).filter(o=>o.text.trim()):[];
  let bad=false;
  let ids:string[]=[];
  if(choice){const labels=key.toUpperCase().split(',').map(x=>x.trim());const mapped=labels.map(label=>(options as Array<{id:string;text:string;letter?:string}>).find(o=>o.letter===label)?.id);bad=mapped.some(x=>!x);ids=mapped.filter((x):x is string=>!!x);}
  if(type==='TRUE_FALSE'){bad=!['BENAR','SALAH'].includes(key.toUpperCase());ids=bad?[]:[options[key.toUpperCase()==='BENAR'?0:1]!.id];}
  if(!choice&&optionValues.some(x=>x.trim()))bad=true;
  if(type==='ESSAY'&&key)bad=true;
  // Require contiguous option columns so labels shown after import match the template.
  if(choice&&optionValues.slice(0,options.length).some(x=>!x.trim()))bad=true;
  const parsed=questionInput.safeParse({type,prompt:v[1],options:options.map(({id,text})=>({id,text})),correct_ids:ids,answers:type==='SHORT_ANSWER'?key.split('||').map(x=>x.trim()):[],weight:v[9]!.trim()?Number(v[9]):1,explanation:v[10],rubric:v[11]});
  if(bad||!parsed.success){errors.push({row,message:bad?'Opsi/kunci tidak sesuai template atau tipe soal.':parsed.error!.issues[0]!.message});continue;}
  rows.push({row,content:parsed.data});
 }
 if(!rows.length&&!errors.length)errors.push({row:1,message:'File tidak berisi soal.'});
 return {valid:errors.length===0,rows,errors};
}
export class QuestionExcel {
 constructor(readonly service:QuestionService){}
 async preview(actor:UserRow,unit:string,bank:string,body:unknown){await this.service.bank(this.service.auth.repo,actor,unit,bank);const {file}=questionImportSchema.parse(body);return parseQuestions(file);}
 async confirm(actor:UserRow,unit:string,bankId:string,body:unknown,meta:RequestMeta){
  const preview=await this.preview(actor,unit,bankId,body);
  if(!preview.valid)throw invalid('Import ditolak seluruhnya. Perbaiki baris pada preview.');
  return this.service.auth.repo.transaction(async repo=>{
   const bank=await this.service.bank(repo,actor,unit,bankId);await this.service.draft(repo,bank);
   for(const row of preview.rows)await this.service.insert(repo,bankId,questionInput.parse(row.content));
   await this.service.audit(repo,actor,unit,'QUESTIONS_IMPORTED',meta);return {count:preview.rows.length};
  });
 }
}
