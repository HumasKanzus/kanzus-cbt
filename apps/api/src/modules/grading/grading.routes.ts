import type {FastifyInstance,FastifyRequest} from 'fastify';
import {z} from 'zod';
import {gradeRevision,gradeReason,manualGrade,gradingBatch} from '@kanzus/shared';
import type {AuthService} from '../auth/auth.service.js';
import {HttpError} from '../../lib/http-error.js';
import {GradingService} from './grading.service.js';
import {resultWorkbook} from './grading.excel.js';
const unit=z.object({unitId:z.uuid()}),exam=unit.extend({examId:z.uuid()}),result=exam.extend({id:z.uuid()});
export async function gradingRoutes(app:FastifyInstance,auth:AuthService){
 const service=new GradingService(auth),base='/api/grading/:unitId',ctx=(r:FastifyRequest)=>{auth.requireUser(r.authContext);return r.authContext!;},meta=(r:FastifyRequest)=>({sourceIp:r.ip,requestId:r.id});
 app.get('/api/my-results/:unitId',async r=>service.student(ctx(r),unit.parse(r.params).unitId));
 app.get(base,async r=>service.list(ctx(r),unit.parse(r.params).unitId));
 app.get(`${base}/exams/:examId`,async r=>{const p=exam.parse(r.params);return service.overview(ctx(r),p.unitId,p.examId);});
 app.post(`${base}/exams/:examId/auto`,async r=>{const p=exam.parse(r.params);z.strictObject({}).parse(r.body);return service.autoBatch(ctx(r),p.unitId,p.examId,meta(r));});
 app.post(`${base}/exams/:examId/attempts/:attemptId/auto`,async r=>{const p=exam.extend({attemptId:z.uuid()}).parse(r.params);z.strictObject({}).parse(r.body);return service.auto(ctx(r),p.unitId,p.examId,p.attemptId,meta(r));});
 app.get(`${base}/exams/:examId/results/:id`,async r=>{const p=result.parse(r.params);return service.detail(ctx(r),p.unitId,p.examId,p.id);});
 app.post(`${base}/exams/:examId/results/:id/questions/:snapshotId`,async r=>{const p=result.extend({snapshotId:z.uuid()}).parse(r.params);return service.manual(ctx(r),p.unitId,p.examId,p.id,p.snapshotId,manualGrade.parse(r.body),meta(r));});
 app.get(`${base}/exams/:examId/results/:id/images/:snapshotId`,async(r,reply)=>{const p=result.extend({snapshotId:z.uuid()}).parse(r.params);const image=await service.image(ctx(r),p.unitId,p.examId,p.id,p.snapshotId);return reply.type(image.mime).header('X-Content-Type-Options','nosniff').send(image.data);});
 for(const action of ['finalize','reopen','release','revoke']as const)app.post(`${base}/exams/:examId/results/:id/${action}`,async r=>{const p=result.parse(r.params);const input=(action==='reopen'||action==='revoke'?gradeReason:gradeRevision).parse(r.body);return service.action(ctx(r),p.unitId,p.examId,p.id,action,input,meta(r));});
 for(const action of ['finalize','release']as const)app.post(`${base}/exams/:examId/batch/${action}`,async r=>{const p=exam.parse(r.params),input=gradingBatch.parse(r.body),c=ctx(r);await service.overview(c,p.unitId,p.examId);const outcomes=[];for(const item of input.items){try{const result=await service.action(c,p.unitId,p.examId,item.id,action,item,meta(r));outcomes.push({id:item.id,ok:true,revision:result.revision});}catch(error){if(!(error instanceof HttpError&&[400,409].includes(error.statusCode)))throw error;outcomes.push({id:item.id,ok:false,message:error.message});}}return {items:outcomes};});
 app.get(`${base}/exams/:examId/export`,async(r,reply)=>{const p=exam.parse(r.params),filter=z.strictObject({class_id:z.uuid().optional(),status:z.enum(['NOT_GRADED','PENDING_MANUAL','READY_TO_FINALIZE','FINALIZED']).optional()}).parse(r.query);const data=await service.exportData(ctx(r),p.unitId,p.examId,meta(r));return reply.header('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').header('Content-Disposition',`attachment; filename="hasil-${p.examId}.xlsx"`).header('Cache-Control','no-store').send(await resultWorkbook(data,filter.class_id,filter.status));});
}
