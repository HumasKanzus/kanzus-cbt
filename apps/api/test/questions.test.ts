import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import ExcelJS from 'exceljs';
import sharp from 'sharp';
import { questionInput } from '@kanzus/shared';
import { questionTemplate, parseQuestions } from '../src/modules/questions/questions.excel.js';
import { duplicateContent, decodeImage } from '../src/modules/questions/questions.service.js';
const options=['A','B'].map(text=>({id:randomUUID(),text}));
const mc={type:'MULTIPLE_CHOICE',prompt:'اختر الإجابة\n2 + 2',options,correct_ids:[options[0]!.id]};
test('Question contract preserves Unicode, stable keys and positive decimal weight',()=>{
 const q=questionInput.parse({...mc,weight:1.125,direction:'rtl'});assert.equal(q.prompt,mc.prompt);assert.equal(q.weight,1.125);assert.equal(questionInput.parse({...q,options:[...q.options].reverse()}).correct_ids[0],options[0]!.id);
 for(const weight of [0,-1,NaN,Infinity,0.0001])assert.equal(questionInput.safeParse({...mc,weight}).success,false);
});
test('Question contract rejects wrong option counts, keys, duplicate IDs and extra fields',()=>{
 for(const change of [{options:[options[0]]},{options:Array.from({length:7},()=>({id:randomUUID(),text:'A'}))},{correct_ids:[]},{correct_ids:[randomUUID()]},{options:[options[0],options[0]]},{correct_ids:[options[0]!.id,options[0]!.id]},{rawHtml:'bad'},{answers:['invalid']}])assert.equal(questionInput.safeParse({...mc,...change}).success,false);
});
test('All five types enforce their own key structures',()=>{
 assert.equal(questionInput.safeParse({...mc,type:'MULTIPLE_RESPONSE'}).success,false);
 assert.ok(questionInput.parse({...mc,type:'MULTIPLE_RESPONSE',correct_ids:options.map(o=>o.id)}));
 assert.equal(questionInput.safeParse({...mc,type:'TRUE_FALSE'}).success,false);
 assert.ok(questionInput.parse({...mc,type:'TRUE_FALSE',options:options.map((o,i)=>({...o,text:i?'Salah':'Benar'}))}));
 assert.equal(questionInput.safeParse({type:'SHORT_ANSWER',prompt:'x'}).success,false);
 assert.deepEqual(questionInput.parse({type:'SHORT_ANSWER',prompt:'x',answers:[' ١٢ ','012','نعم']}).answers,['١٢','012','نعم']);
 assert.ok(questionInput.parse({type:'ESSAY',prompt:'x',rubric:'Pedoman'}));assert.equal(questionInput.safeParse({type:'ESSAY',prompt:'x',answers:['invalid']}).success,false);
});
test('Duplication remaps option UUIDs and keeps key relationships',()=>{const original=questionInput.parse(mc);const copy=duplicateContent(original);assert.notEqual(copy.options[0]!.id,original.options[0]!.id);assert.equal(copy.correct_ids[0],copy.options[0]!.id);});
test('Excel template imports all five types and converts labels into UUIDs',async()=>{const result=await parseQuestions((await questionTemplate()).toString('base64'));assert.equal(result.valid,true);assert.equal(result.rows.length,5);for(const row of result.rows)questionInput.parse(row.content);assert.match(result.rows[0]!.content.correct_ids[0]!,/^[a-f0-9-]{36}$/);});
test('Excel rejects formulas, gaps, unknown types, invalid keys and weight with row numbers',async()=>{
 const w=new ExcelJS.Workbook();await w.xlsx.load(await questionTemplate() as unknown as Parameters<typeof w.xlsx.load>[0]);const s=w.worksheets[0]!;
 s.getRow(2).getCell(2).value={formula:'1+1'};s.getRow(3).getCell(9).value='F';s.getRow(4).getCell(1).value='UNKNOWN';s.getRow(5).getCell(10).value='0';s.getRow(6).getCell(3).value='forbidden';
 const r=await parseQuestions(Buffer.from(await w.xlsx.writeBuffer()).toString('base64'));assert.equal(r.valid,false);assert.deepEqual(r.errors.map(e=>e.row),[2,3,4,5,6]);
});
test('Excel rejects malformed archives and more than 250 rows',async()=>{
 await assert.rejects(parseQuestions(Buffer.from('notzip').toString('base64')));
 const w=new ExcelJS.Workbook();await w.xlsx.load(await questionTemplate() as unknown as Parameters<typeof w.xlsx.load>[0]);for(let i=0;i<250;i++)w.worksheets[0]!.addRow(['ESSAY','x']);await assert.rejects(parseQuestions(Buffer.from(await w.xlsx.writeBuffer()).toString('base64')));
});
test('Images are decoded by content and re-encoded without relying on extension',async()=>{for(const format of ['png','jpeg','webp'] as const){const original=await sharp({create:{width:10,height:10,channels:3,background:'white'}}).toFormat(format).toBuffer();const result=await decodeImage(original.toString('base64'));assert.equal((await sharp(result).metadata()).format,'webp');}});
test('Images reject SVG, malformed content, oversized payload and pixel bombs',async()=>{
 for(const bytes of [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),Buffer.from('not image'),Buffer.alloc(2097153)])await assert.rejects(decodeImage(bytes.toString('base64')));
 const large=await sharp({create:{width:5000,height:4000,channels:3,background:'white'}}).png().toBuffer();await assert.rejects(decodeImage(large.toString('base64')));
});
