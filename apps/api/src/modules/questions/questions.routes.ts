import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { bankStatus } from '@kanzus/shared';
import type { AuthService } from '../auth/auth.service.js';
import { QuestionService } from './questions.service.js';
import { QuestionExcel, questionTemplate } from './questions.excel.js';
const scope=z.object({unitId:z.uuid()});const bank=scope.extend({bankId:z.uuid()});const question=bank.extend({questionId:z.uuid()});
export async function questionRoutes(app:FastifyInstance,auth:AuthService){
 const service=new QuestionService(auth);const excel=new QuestionExcel(service);const base='/api/question-banks/:unitId';
 const actor=(r:Parameters<AuthService['requireUser']>[0])=>auth.requireUser(r);const meta=(r:{ip:string;id:string})=>({sourceIp:r.ip,requestId:r.id});
 app.get(base,async r=>service.list(actor(r.authContext),scope.parse(r.params).unitId));
 app.post(base,async(r,reply)=>reply.code(201).send(await service.saveBank(actor(r.authContext),scope.parse(r.params).unitId,r.body,meta(r))));
 app.get(`${base}/:bankId`,async r=>{const p=bank.parse(r.params);return service.detail(actor(r.authContext),p.unitId,p.bankId);});
 app.put(`${base}/:bankId`,async r=>{const p=bank.parse(r.params);return service.saveBank(actor(r.authContext),p.unitId,r.body,meta(r),p.bankId);});
 app.post(`${base}/:bankId/delete`,async r=>{z.strictObject({}).parse(r.body);const p=bank.parse(r.params);return service.remove(actor(r.authContext),p.unitId,p.bankId,undefined,meta(r));});
 app.post(`${base}/:bankId/status`,async r=>{const p=bank.parse(r.params);return service.status(actor(r.authContext),p.unitId,p.bankId,z.strictObject({status:bankStatus}).parse(r.body).status,meta(r));});
 app.post(`${base}/:bankId/duplicate`,async r=>{z.strictObject({}).parse(r.body);const p=bank.parse(r.params);return service.duplicate(actor(r.authContext),p.unitId,p.bankId,undefined,meta(r));});
 app.post(`${base}/:bankId/reorder`,async r=>{const p=bank.parse(r.params);return service.reorder(actor(r.authContext),p.unitId,p.bankId,z.strictObject({ids:z.array(z.uuid()).max(1000)}).parse(r.body).ids,meta(r));});
 app.post(`${base}/:bankId/questions`,async(r,reply)=>{const p=bank.parse(r.params);return reply.code(201).send(await service.saveQuestion(actor(r.authContext),p.unitId,p.bankId,r.body,meta(r)));});
 app.put(`${base}/:bankId/questions/:questionId`,async r=>{const p=question.parse(r.params);return service.saveQuestion(actor(r.authContext),p.unitId,p.bankId,r.body,meta(r),p.questionId);});
 for(const action of ['delete','duplicate'] as const)app.post(`${base}/:bankId/questions/:questionId/${action}`,async r=>{z.strictObject({}).parse(r.body);const p=question.parse(r.params);return action==='delete'?service.remove(actor(r.authContext),p.unitId,p.bankId,p.questionId,meta(r)):service.duplicate(actor(r.authContext),p.unitId,p.bankId,p.questionId,meta(r));});
 app.post(`${base}/:bankId/questions/:questionId/image`,{bodyLimit:2900000},async r=>{const p=question.parse(r.params);const body=z.strictObject({file:z.string().max(2800000).nullable()}).parse(r.body);return service.setImage(actor(r.authContext),p.unitId,p.bankId,p.questionId,body.file,meta(r));});
 app.get(`${base}/:bankId/questions/:questionId/image`,async(r,reply)=>{const p=question.parse(r.params);const image=await service.image(actor(r.authContext),p.unitId,p.bankId,p.questionId);return reply.header('Content-Type',image.mime).header('Content-Disposition','inline').header('X-Content-Type-Options','nosniff').send(image.data);});
 app.get(`${base}/:bankId/import/template`,async(r,reply)=>{const p=bank.parse(r.params);await service.bank(auth.repo,actor(r.authContext),p.unitId,p.bankId);return reply.header('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').header('Content-Disposition','attachment; filename="template-soal.xlsx"').send(await questionTemplate());});
 for(const action of ['preview','confirm'] as const)app.post(`${base}/:bankId/import/${action}`,async r=>{const p=bank.parse(r.params);return action==='preview'?excel.preview(actor(r.authContext),p.unitId,p.bankId,r.body):excel.confirm(actor(r.authContext),p.unitId,p.bankId,r.body,meta(r));});
}
