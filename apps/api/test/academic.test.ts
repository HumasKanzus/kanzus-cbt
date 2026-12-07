import {test} from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import {academicYearInput,semesterInput,classInput} from '@kanzus/shared';
import {parseWorkbook,inspectXlsx,template} from '../src/modules/academic/academic.excel.js';
test('academic contracts validate dates, normalize class names and reject unknown fields',()=>{
 assert.equal(academicYearInput.safeParse({name:'2026/2027',start_date:'2027-01-01',end_date:'2026-01-01',active:false}).success,false);
 assert.equal(semesterInput.safeParse({year_id:'bad',name:'OTHER',start_date:'2026-01-01',end_date:'2026-06-01',active:true}).success,false);
 assert.equal(classInput.parse({year_id:'11111111-1111-4111-8111-111111111111',name:' vii a ',grade:'VII',active:true}).name,'VII A');
});
test('Excel templates are genuine xlsx with text columns and zero-prefixed identifiers survive',async()=>{
 const file=await template('students');inspectXlsx(file);const w=new ExcelJS.Workbook();await w.xlsx.load(file as unknown as Parameters<typeof w.xlsx.load>[0]);w.worksheets[0]!.addRow(['000123','Siswa Test','000456','VII A']);
 const result=await parseWorkbook(Buffer.from(await w.xlsx.writeBuffer()).toString('base64'),'students');assert.equal(result.valid,true);assert.equal(result.rows[0]!.nis,'000123');assert.equal(result.rows[0]!.username,'000456');
});
test('Excel rejects numeric identifiers, formulas and duplicate rows with row numbers',async()=>{
 const w=new ExcelJS.Workbook();const s=w.addWorksheet('Data');s.addRow(['NIS','NAMA_LENGKAP','USERNAME','KELAS']);s.addRow([123,'Siswa','valid-user','VII A']);s.addRow(['0001','Siswa','same-user','VII A']);s.addRow(['0002','Siswa','same-user','VII A']);s.addRow(['0003',{formula:'1+1'},'formula-user','VII A']);
 const result=await parseWorkbook(Buffer.from(await w.xlsx.writeBuffer()).toString('base64'),'students');assert.equal(result.valid,false);assert.deepEqual(result.errors.map(e=>e.row),[2,4,5]);
});
test('Excel rejects malformed and oversized archives before workbook loading',async()=>{
 assert.throws(()=>inspectXlsx(Buffer.alloc(600000)),/512 KiB/);await assert.rejects(parseWorkbook('not-base64','teachers'));await assert.rejects(parseWorkbook(Buffer.from('notzip').toString('base64'),'teachers'));
});
