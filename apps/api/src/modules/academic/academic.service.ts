import { sql, type SQL } from 'drizzle-orm';
import { academicYearInput, semesterInput, classInput, subjectInput, placementInput, assignmentInput, personInput, type AcademicKind } from '@kanzus/shared';
import { AuthService, forbidden, type RequestMeta } from '../auth/auth.service.js';
import { AuthRepository, type UserRow } from '../auth/auth.repository.js';
import { HttpError } from '../../lib/http-error.js';
import type { z } from 'zod';
export type Row = Record<string, unknown>;
export async function rows<T = Row>(repo: AuthRepository, query: SQL): Promise<T[]> { return (await repo.db.execute(query)).rows.map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>[key,value instanceof Date?value.toISOString():value]))) as T[]; }
export const invalid = (message: string) => new HttpError(400,'ACADEMIC_INVALID',message);
export const tables: Record<AcademicKind,string>={years:'academic_years',semesters:'academic_semesters',classes:'academic_classes',subjects:'academic_subjects',placements:'academic_placements',assignments:'academic_assignments'};
const inputs={years:academicYearInput,semesters:semesterInput,classes:classInput,subjects:subjectInput,placements:placementInput,assignments:assignmentInput};
export class AcademicService {
  constructor(readonly auth: AuthService) {}
  async scope(repo: AuthRepository, actor: UserRow, unit: string, write=false) {
    const user=await repo.userById(actor.id);
    if(!user?.active||user.mustChangePassword)throw forbidden();
    const auth=new AuthService(repo,this.auth.env);await auth.requireUnit(user,unit);
    if(write&&!['SUPER_ADMIN','ADMIN_UNIT'].includes(user.role))throw forbidden();
    return user;
  }
  async record(repo: AuthRepository,kind: AcademicKind,unit:string,id:string) {
    const row=(await rows(repo,sql`select * from ${sql.raw(tables[kind])} where id=${id} and unit_id=${unit}`))[0];
    if(!row)throw invalid('Relasi tidak ditemukan dalam unit ini.');return row;
  }
  async member(repo: AuthRepository,unit:string,id:string,role:'TEACHER'|'STUDENT') {
    const user=await repo.userById(id);
    if(!user?.active||user.role!==role||!(await repo.userMemberships(id)).some(m=>m.unitId===unit))throw invalid('Akun atau keanggotaan tidak aktif/sesuai unit.');
    return user;
  }
  teacherClass(user:UserRow,unit:string,classId:SQL):SQL {
    return sql`exists(select 1 from academic_assignments a join academic_semesters s on s.id=a.semester_id join academic_years y on y.id=a.year_id join academic_subjects sub on sub.id=a.subject_id join academic_classes ac on ac.id=a.class_id where a.unit_id=${unit} and a.teacher_id=${user.id} and a.class_id=${classId} and a.active and s.active and y.active and sub.active and ac.active)`;
  }
  async list(actor:UserRow,unit:string,kind:AcademicKind) {
    const repo=this.auth.repo;const user=await this.scope(repo,actor,unit);
    if(user.role==='STUDENT'&&kind!=='placements')throw forbidden();
    let scope=sql`true`;
    if(user.role==='STUDENT')scope=sql`t.user_id=${user.id}`;
    if(user.role==='TEACHER') {
      if(kind==='classes')scope=this.teacherClass(user,unit,sql`t.id`);
      else if(kind==='placements')scope=sql`t.active and u.active and u.role='STUDENT' and m.active and ${this.teacherClass(user,unit,sql`t.class_id`)}`;
      else if(kind==='assignments')scope=sql`t.teacher_id=${user.id}`;
      else scope=sql`exists(select 1 from academic_assignments a where a.unit_id=${unit} and a.teacher_id=${user.id} and a.active and ${kind==='years'?sql`a.year_id=t.id`:kind==='semesters'?sql`a.semester_id=t.id`:sql`a.subject_id=t.id`})`;
    }
    if(kind==='classes')return rows(repo,sql`select t.*,y.name as year_name,(select count(*)::int from academic_placements p join auth_users u on u.id=p.user_id join auth_memberships m on m.user_id=u.id and m.unit_id=p.unit_id where p.class_id=t.id and p.active and u.active and u.role='STUDENT' and m.active) as student_count from academic_classes t join academic_years y on y.id=t.year_id where t.unit_id=${unit} and ${scope} order by y.start_date desc,t.name,t.id`);
    if(kind==='semesters')return rows(repo,sql`select t.*,y.name as year_name from academic_semesters t join academic_years y on y.id=t.year_id where t.unit_id=${unit} and ${scope} order by y.start_date desc,t.start_date,t.id`);
    if(kind==='placements')return rows(repo,sql`select t.*,u.display_name,u.username,m.nis,c.name as class_name,y.name as year_name,y.active as year_active from academic_placements t join auth_users u on u.id=t.user_id join auth_memberships m on m.user_id=u.id and m.unit_id=t.unit_id join academic_classes c on c.id=t.class_id join academic_years y on y.id=t.year_id where t.unit_id=${unit} and ${scope} order by t.created_at desc,t.id`);
    if(kind==='assignments')return rows(repo,sql`select t.*,u.display_name as teacher_name,c.name as class_name,s.name as subject_name,y.name as year_name,sem.name as semester_name,y.active as year_active,sem.active as semester_active,c.active as class_active,s.active as subject_active from academic_assignments t join auth_users u on u.id=t.teacher_id join academic_classes c on c.id=t.class_id join academic_subjects s on s.id=t.subject_id join academic_years y on y.id=t.year_id join academic_semesters sem on sem.id=t.semester_id where t.unit_id=${unit} and ${scope} order by y.start_date desc,c.name,s.name,t.id`);
    return rows(repo,sql`select t.* from ${sql.raw(tables[kind])} t where t.unit_id=${unit} and ${scope} order by t.name,t.id`);
  }
  async save(actor:UserRow,unit:string,kind:AcademicKind,input:unknown,meta:RequestMeta,id?:string) {
    const value=inputs[kind].parse(input) as Row;
    return this.auth.repo.transaction(async repo=>{
      await this.scope(repo,actor,unit,true);
      const old=id?await this.record(repo,kind,unit,id):null;
      const auth=new AuthService(repo,this.auth.env);
      if(kind==='years') {
        const outside=await rows(repo,sql`select id from academic_semesters where year_id=${id??'00000000-0000-0000-0000-000000000000'} and (start_date<${value.start_date}::date or end_date>${value.end_date}::date)`);
        if(outside.length)throw invalid('Tanggal tahun ajaran tidak boleh mengecualikan semester yang tersimpan.');
        if(value.active) {
          await repo.db.execute(sql`update academic_semesters set active=false where unit_id=${unit} and year_id<>${id??'00000000-0000-0000-0000-000000000000'}`);
          await repo.db.execute(sql`update academic_years set active=false where unit_id=${unit} and id<>${id??'00000000-0000-0000-0000-000000000000'}`);
        }else if(id)await repo.db.execute(sql`update academic_semesters set active=false where year_id=${id}`);
      }
      if(kind==='semesters') {
        const year=await this.record(repo,'years',unit,String(value.year_id));
        if(String(value.start_date)<String(year.start_date).slice(0,10)||String(value.end_date)>String(year.end_date).slice(0,10))throw invalid('Tanggal semester harus di dalam tahun ajaran.');
        if(value.active&&!year.active)throw invalid('Aktifkan tahun ajaran sebelum semester.');
        if(value.active)await repo.db.execute(sql`update academic_semesters set active=false where unit_id=${unit} and id<>${id??'00000000-0000-0000-0000-000000000000'}`);
      }
      if(kind==='classes')await this.record(repo,'years',unit,String(value.year_id));
      if(kind==='placements') {
        await this.member(repo,unit,String(value.user_id),'STUDENT');
        const cls=await this.record(repo,'classes',unit,String(value.class_id));
        if(cls.year_id!==value.year_id||value.active&&!cls.active)throw invalid('Kelas/tahun ajaran tidak sesuai atau kelas nonaktif.');
        if(old&&(old.user_id!==value.user_id||old.year_id!==value.year_id))throw invalid('Identitas histori penempatan tidak dapat diubah.');
        if(old&&old.class_id===value.class_id) {
          if(value.active)await repo.db.execute(sql`update academic_placements set active=false,ended_at=now() where user_id=${value.user_id} and unit_id=${unit} and year_id=${value.year_id} and active and id<>${id!}`);
          const result=(await rows(repo,sql`update academic_placements set active=${value.active},ended_at=case when ${value.active} then null else now() end where id=${id!} and unit_id=${unit} returning *`))[0]!;
          await repo.audit({...meta,actorId:actor.id,unitId:unit,event:'PLACEMENT_UPDATED',outcome:'SUCCESS'});return result;
        }
        if(value.active)await repo.db.execute(sql`update academic_placements set active=false,ended_at=now() where user_id=${value.user_id} and unit_id=${unit} and year_id=${value.year_id} and active`);
        id=undefined; // transfer creates a new row; the previous row remains history.
      }
      if(kind==='assignments') {
        await this.member(repo,unit,String(value.teacher_id),'TEACHER');
        const cls=await this.record(repo,'classes',unit,String(value.class_id));const semester=await this.record(repo,'semesters',unit,String(value.semester_id));const subject=await this.record(repo,'subjects',unit,String(value.subject_id));
        if(cls.year_id!==value.year_id||semester.year_id!==value.year_id||value.active&&(!cls.active||!subject.active))throw invalid('Relasi penugasan tidak sesuai tahun/unit atau nonaktif.');
      }
      const table=sql.raw(tables[kind]);const keys=Object.keys(value);
      const result=id?(await rows(repo,sql`update ${table} set ${sql.join(keys.map(k=>sql`${sql.identifier(k)}=${value[k]}`),sql`, `)} where id=${id} and unit_id=${unit} returning *`))[0]!:(await rows(repo,sql`insert into ${table} (${sql.join(['unit_id',...keys].map(k=>sql.identifier(k)),sql`, `)}) values (${sql.join([sql`${unit}`,...keys.map(k=>sql`${value[k]}`)],sql`, `)}) returning *`))[0]!;
      await repo.audit({...meta,actorId:actor.id,unitId:unit,event:`ACADEMIC_${kind.toUpperCase()}_${id?'UPDATED':'CREATED'}`,outcome:'SUCCESS'});
      return result;
    });
  }
  async people(actor:UserRow,unit:string,role:'STUDENT'|'TEACHER',year?:string) {
    const repo=this.auth.repo;const user=await this.scope(repo,actor,unit);
    if(user.role==='STUDENT'||user.role==='TEACHER'&&role==='TEACHER')throw forbidden();
    const scope=user.role==='TEACHER'?sql`u.active and p.active and ${this.teacherClass(user,unit,sql`p.class_id`)}`:sql`true`;
    return rows(repo,sql`select u.id,u.username,u.display_name,u.active,u.must_change_password,m.nis,p.class_id,p.year_id,c.name as class_name,y.name as year_name from auth_users u join auth_memberships m on m.user_id=u.id and m.unit_id=${unit} and m.active left join academic_placements p on p.user_id=u.id and p.unit_id=${unit} and p.active ${year?sql`and p.year_id=${year}`:sql``} left join academic_classes c on c.id=p.class_id left join academic_years y on y.id=p.year_id where u.role=${role} and ${scope} order by u.display_name,u.id,p.year_id`);
  }
  async person(actor:UserRow,unit:string,role:'STUDENT'|'TEACHER',input:unknown,meta:RequestMeta,id?:string) {
    const value=personInput.parse(input);
    if(role==='STUDENT'&&!value.nis||role==='TEACHER'&&value.nis!==null)throw invalid('NIS wajib untuk siswa dan kosong untuk guru.');
    if(value.mode==='create') {
      if(id||!value.temporaryPassword)throw invalid('Password awal unik wajib untuk akun baru.');
      await this.scope(this.auth.repo,actor,unit,true);
      return {id:await this.auth.createAccount(actor,{username:value.username,displayName:value.displayName,role,active:value.active,temporaryPassword:value.temporaryPassword,memberships:[{unitId:unit,nis:value.nis,assignments:[]}]},meta)};
    }
    return this.auth.repo.transaction(async repo=>{
      await this.scope(repo,actor,unit,true);const target=id?await repo.userById(id):await repo.userByUsername(value.username);
      if(!target||target.role!==role)throw invalid('Akun dengan role yang sesuai tidak ditemukan.');
      if(value.mode==='edit'&&!id||value.mode==='link'&&id)throw invalid('Mode akun tidak sesuai.');
      await this.auth.canManage(repo,actor,target);
      const existing=await repo.userMemberships(target.id);
      const all=[...existing.filter(m=>m.unitId!==unit).map(m=>({unitId:m.unitId,nis:m.nis,assignments:m.assignments})),{unitId:unit,nis:value.nis,assignments:existing.find(m=>m.unitId===unit)?.assignments??[]}];
      await new AuthService(repo,this.auth.env).updateAccount(actor,target.id,{username:value.username,displayName:value.displayName,role,active:value.active,memberships:all},meta);
      return{id:target.id};
    });
  }
  async summary(actor:UserRow,unit:string) {
    const repo=this.auth.repo;await this.scope(repo,actor,unit,true);
    return (await rows(repo,sql`select (select count(*)::int from auth_users u join auth_memberships m on m.user_id=u.id where m.unit_id=${unit} and m.active and u.active and u.role='STUDENT') as students,(select count(*)::int from auth_users u join auth_memberships m on m.user_id=u.id where m.unit_id=${unit} and m.active and u.active and u.role='TEACHER') as teachers,(select count(*)::int from academic_classes c join academic_years y on y.id=c.year_id where c.unit_id=${unit} and c.active and y.active) as classes,(select count(*)::int from academic_subjects where unit_id=${unit} and active) as subjects,(select count(*)::int from academic_assignments a join academic_years y on y.id=a.year_id join academic_semesters s on s.id=a.semester_id join academic_classes c on c.id=a.class_id join academic_subjects sub on sub.id=a.subject_id join auth_users u on u.id=a.teacher_id join auth_memberships m on m.user_id=u.id and m.unit_id=a.unit_id where a.unit_id=${unit} and a.active and y.active and s.active and c.active and sub.active and u.active and u.role='TEACHER' and m.active) as assignments,(select name from academic_years where unit_id=${unit} and active) as year,(select name from academic_semesters where unit_id=${unit} and active) as semester`))[0]!;
  }
}
