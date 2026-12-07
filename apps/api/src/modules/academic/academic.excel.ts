import ExcelJS from 'exceljs';
import { randomBytes } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { importInput, personInput, type ImportRow, type ImportPreview, type AccountInput } from '@kanzus/shared';
import { AcademicService, rows, invalid } from './academic.service.js';
import type { UserRow, AuthRepository } from '../auth/auth.repository.js';
import type { RequestMeta } from '../auth/auth.service.js';
import { hashPassword } from '../auth/password.js';

export function inspectXlsx(bytes:Buffer) {
  if(bytes.length>512*1024||bytes.length<22||bytes.readUInt32LE(0)!==0x04034b50)throw invalid('File .xlsx tidak valid atau melebihi 512 KiB.');
  let eocd=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){if(bytes.readUInt32LE(i)===0x06054b50){eocd=i;break;}}
  if(eocd<0)throw invalid('Arsip Excel tidak valid.');
  const count=bytes.readUInt16LE(eocd+10);let offset=bytes.readUInt32LE(eocd+16);let size=0;
  if(count>64||count<1)throw invalid('Struktur Excel terlalu besar.');
  for(let i=0;i<count;i++) {
    if(offset+46>bytes.length||bytes.readUInt32LE(offset)!==0x02014b50)throw invalid('Struktur Excel tidak valid.');
    const flags=bytes.readUInt16LE(offset+8),method=bytes.readUInt16LE(offset+10);
    size+=bytes.readUInt32LE(offset+24);if(flags&1||![0,8].includes(method)||size>8*1024*1024)throw invalid('Excel terenkripsi/terlalu besar tidak didukung.');
    const length=46+bytes.readUInt16LE(offset+28)+bytes.readUInt16LE(offset+30)+bytes.readUInt16LE(offset+32);
    if(offset+length>bytes.length)throw invalid('Arsip Excel terpotong.');offset+=length;
  }
}
export async function template(kind:'students'|'teachers') {
  const workbook=new ExcelJS.Workbook();const sheet=workbook.addWorksheet(kind==='students'?'Siswa':'Guru');
  const headers=kind==='students'?['NIS','NAMA_LENGKAP','USERNAME','KELAS']:['NAMA_LENGKAP','USERNAME'];
  sheet.addRow(headers);sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF142B50'}};
  sheet.columns=headers.map(()=>({width:28,style:{numFmt:'@'}}));
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
export async function parseWorkbook(file:string,kind:'students'|'teachers'):Promise<ImportPreview> {
  if(!/^[A-Za-z0-9+/]+={0,2}$/.test(file))throw invalid('File base64 tidak valid.');
  const bytes=Buffer.from(file,'base64');inspectXlsx(bytes);
  const workbook=new ExcelJS.Workbook();try {await workbook.xlsx.load(bytes as unknown as Parameters<typeof workbook.xlsx.load>[0]);}catch{throw invalid('File Excel tidak dapat dibaca.');}
  if(workbook.worksheets.length!==1)throw invalid('Gunakan satu sheet sesuai template.');
  const sheet=workbook.worksheets[0]!;
  if(sheet.rowCount>251||sheet.columnCount>4)throw invalid('Maksimum 250 baris data dan kolom sesuai template.');
  const headers=kind==='students'?['NIS','NAMA_LENGKAP','USERNAME','KELAS']:['NAMA_LENGKAP','USERNAME'];
  if(headers.some((h,i)=>sheet.getRow(1).getCell(i+1).value!==h))throw invalid('Header tidak sesuai template.');
  const result:ImportPreview={rows:[],errors:[],valid:false};const names=new Set<string>();const numbers=new Set<string>();
  for(let line=2;line<=sheet.rowCount;line++) {
    const values=headers.map((_,i)=>sheet.getRow(line).getCell(i+1).value);
    if(values.every(v=>v===null||v===''))continue;
    if(values.some(v=>typeof v!=='string')){result.errors.push({row:line,message:'Semua kolom harus teks; jangan gunakan formula atau angka. Format NIS/username sebagai Text agar nol awal tersimpan.'});continue;}
    const v=values as string[];const row:ImportRow={row:line,nis:kind==='students'?v[0]!.trim():null,displayName:v[kind==='students'?1:0]!.trim(),username:v[kind==='students'?2:1]!.trim().toLowerCase(),className:kind==='students'?v[3]!.trim().toUpperCase():null};
    const parsed=personInput.safeParse({mode:'create',username:row.username,displayName:row.displayName,nis:row.nis,active:true});
    if(!parsed.success||kind==='students'&&!row.className){result.errors.push({row:line,message:'Nama, username, NIS atau kelas tidak valid.'});continue;}
    if(names.has(row.username)||row.nis!==null&&numbers.has(row.nis)){result.errors.push({row:line,message:'Username/NIS duplikat dalam file.'});continue;}
    names.add(row.username);if(row.nis)numbers.add(row.nis);result.rows.push(row);
  }
  if(!result.rows.length&&!result.errors.length)result.errors.push({row:1,message:'File tidak berisi data.'});
  result.valid=result.errors.length===0;return result;
}
export class AcademicExcel {
  constructor(readonly service:AcademicService) {}
  async validate(repo:AuthRepository,actor:UserRow,unit:string,kind:'students'|'teachers',year:string,preview:ImportPreview) {
    await this.service.scope(repo,actor,unit,true);await this.service.record(repo,'years',unit,year);
    const classes=await rows(repo,sql`select id,name,active from academic_classes where unit_id=${unit} and year_id=${year}`);
    const mapped=new Map(classes.filter(c=>c.active).map(c=>[String(c.name),String(c.id)]));
    for(const row of preview.rows){
      if(await repo.userByUsername(row.username))preview.errors.push({row:row.row,message:'Username sudah terdaftar; gunakan Hubungkan akun, bukan import.'});
      if(row.nis&&(await rows(repo,sql`select user_id from auth_memberships where unit_id=${unit} and nis=${row.nis}`)).length)preview.errors.push({row:row.row,message:'NIS sudah digunakan dalam unit.'});
      if(kind==='students'&&!mapped.has(row.className!))preview.errors.push({row:row.row,message:'Kelas aktif tidak ditemukan pada tahun/unit pilihan.'});
    }
    preview.valid=preview.errors.length===0;return mapped;
  }
  async preview(actor:UserRow,unit:string,body:unknown) {
    const input=importInput.parse(body);await this.service.scope(this.service.auth.repo,actor,unit,true);
    const result=await parseWorkbook(input.file,input.kind);await this.validate(this.service.auth.repo,actor,unit,input.kind,input.year_id,result);return result;
  }
  async commit(actor:UserRow,unit:string,body:unknown,meta:RequestMeta) {
    const input=importInput.parse(body);const preview=await this.preview(actor,unit,input);
    if(!preview.valid)throw invalid('Import ditolak. Perbaiki seluruh kesalahan preview; tidak ada data dimasukkan.');
    // Bounded hashing happens BEFORE the transaction/advisory lock, avoiding a long auth lock.
    const prepared:Array<{row:ImportRow,password:string,hash:string}>=[];
    for(let i=0;i<preview.rows.length;i+=2){
      prepared.push(...await Promise.all(preview.rows.slice(i,i+2).map(async row=>{const password=randomBytes(24).toString('base64url');return{row,password,hash:await hashPassword(password)};})));
    }
    return this.service.auth.repo.transaction(async repo=>{
      const fresh={rows:preview.rows,errors:[],valid:true} as ImportPreview;
      const classes=await this.validate(repo,actor,unit,input.kind,input.year_id,fresh);
      if(!fresh.valid)throw invalid('Data berubah sejak preview. Import dibatalkan seluruhnya; ulangi preview.');
      for(const item of prepared) {
        const account:AccountInput={username:item.row.username,displayName:item.row.displayName,role:input.kind==='students'?'STUDENT':'TEACHER',active:true,memberships:[{unitId:unit,nis:item.row.nis,assignments:[]}]};
        const id=await this.service.auth.createAccountIn(repo,actor,account,item.hash,meta);
        if(input.kind==='students')await repo.db.execute(sql`insert into academic_placements(unit_id,year_id,user_id,class_id,active) values(${unit},${input.year_id},${id},${classes.get(item.row.className!)},true)`);
      }
      await repo.audit({...meta,actorId:actor.id,unitId:unit,event:'ACADEMIC_IMPORT',outcome:'SUCCESS'});
      return {count:prepared.length,credentials:prepared.map(p=>({username:p.row.username,password:p.password})),message:'Simpan password awal secara aman sekarang. Password tidak akan ditampilkan ulang; reset melalui Manajemen Akun bila hilang.'};
    });
  }
}
