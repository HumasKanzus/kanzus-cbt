import ExcelJS from 'exceljs';
import type {GradingOverview} from '@kanzus/shared';
export async function resultWorkbook(data:GradingOverview,classId?:string,status?:string){
 const workbook=new ExcelJS.Workbook(),sheet=workbook.addWorksheet('Rekap Nilai');
 sheet.addRow(['No','NIS','Nama siswa','Kelas','Mata pelajaran','Nama ujian','Status peserta','Waktu mulai UTC','Waktu submission UTC','Submission reason','Total bobot','Skor otomatis','Skor manual','Total skor','Nilai akhir','Status grading']);
 const participants=data.participants.filter(p=>(!classId||p.class_id===classId)&&(!status||(p.result?.status??'NOT_GRADED')===status));
 for(const [i,p]of participants.entries()){
  const r=p.result;const row=sheet.addRow([i+1,String(p.identity.nis??''),String(p.identity.display_name),String(p.identity.class_name),String(data.exam.subject_name),String(data.exam.title),p.attempt_status,p.started_at??'',p.submitted_at??'',p.reason??'',r?r.maximum_units/1000:null,r?r.automatic_units/1000:null,r?r.manual_units/1000:null,r?.earned_units===null?null:r?r.earned_units!/1000:null,r?.score_hundredths===null?null:r?r.score_hundredths!/100:null,r?.status??'NOT_GRADED']);
  // ExcelJS literal string cells never receive formula objects or hyperlinks.
  for(const col of [2,3,4,5,6,7,8,9,10,16])row.getCell(col).numFmt='@';
  for(const col of [11,12,13,14])row.getCell(col).numFmt='0.000';row.getCell(15).numFmt='0.00';
 }
 sheet.columns.forEach(c=>{c.width=22;});sheet.getRow(1).font={bold:true};sheet.views=[{state:'frozen',ySplit:1}];sheet.autoFilter={from:'A1',to:`P${Math.max(1,sheet.rowCount)}`};
 const summary=workbook.addWorksheet('Ringkasan');summary.addRows([['Ujian',String(data.exam.title)],['Status ujian',data.exam.status],['Jumlah peserta',data.exam.stats.participants],['Submitted',data.exam.stats.submitted],['Finalized (denominator statistik)',data.exam.stats.finalized],['Rata-rata',data.exam.stats.average],['Tertinggi',data.exam.stats.highest],['Terendah',data.exam.stats.lowest],['Filter kelas',classId??'Semua'],['Filter status',status??'Semua']]);summary.columns=[{width:36},{width:40}];return Buffer.from(await workbook.xlsx.writeBuffer());
}
