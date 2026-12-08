import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import {z} from 'zod';
import {saveBatch} from '@kanzus/shared';
import type {AuthService} from '../auth/auth.service.js';
import {EngineService,EngineFault} from './engine.service.js';
const unit=z.object({unitId:z.uuid()}),exam=unit.extend({examId:z.uuid()}),attempt=unit.extend({id:z.uuid()});
export async function engineRoutes(app:FastifyInstance,auth:AuthService){
 const service=new EngineService(auth),base='/api/engine/:unitId';
 const ctx=(r:FastifyRequest)=>{auth.requireUser(r.authContext);return r.authContext!;};
 async function execute(reply:FastifyReply,work:()=>Promise<unknown>){try{return await work();}catch(e){if(e instanceof EngineFault){if(e.statusCode===429)reply.header('Retry-After','300');return reply.code(e.statusCode).send({error:{code:e.code,message:e.message},...(e.conflicts?{conflicts:e.conflicts}:{})});}throw e;}}
 app.get(`${base}/lobby`,async(r,reply)=>execute(reply,()=>service.lobby(ctx(r),unit.parse(r.params).unitId)));
 app.post(`${base}/exams/:examId/start`,async(r,reply)=>execute(reply,async()=>{const p=exam.parse(r.params),body=z.strictObject({token:z.string().max(32).optional()}).parse(r.body);const result=await service.start(ctx(r),p.unitId,p.examId,body.token);if(result.failure){if(result.failure.status===429)reply.header('Retry-After','300');return reply.code(result.failure.status).send({error:{code:result.failure.code,message:result.failure.message}});}return result.state;}));
 app.get(`${base}/attempts/:id`,async(r,reply)=>execute(reply,()=>{const p=attempt.parse(r.params);return service.resume(ctx(r),p.unitId,p.id);}));
 for(const action of ['save','submit']as const)app.post(`${base}/attempts/:id/${action}`,{bodyLimit:131072},async(r,reply)=>execute(reply,()=>{const p=attempt.parse(r.params),body=saveBatch.parse(r.body);return service.save(ctx(r),p.unitId,p.id,body.changes,action==='submit');}));
 app.post(`${base}/attempts/:id/violation`,async(r,reply)=>execute(reply,()=>{const p=attempt.parse(r.params),body=z.strictObject({event_id:z.uuid(),type:z.enum(['VISIBILITY_HIDDEN','FULLSCREEN_EXIT'])}).parse(r.body);return service.violation(ctx(r),p.unitId,p.id,body.event_id,body.type);}));
 app.get(`${base}/attempts/:id/images/:snapshotId`,async(r,reply)=>execute(reply,async()=>{const p=attempt.extend({snapshotId:z.uuid()}).parse(r.params);const image=await service.image(ctx(r),p.unitId,p.id,p.snapshotId);if(!image)return reply.code(403).send({error:{code:'IMAGE_UNAVAILABLE',message:'Gambar tidak tersedia untuk attempt ini.'}});return reply.type(image.mime).header('X-Content-Type-Options','nosniff').send(image.data);}));
 app.get(`${base}/exams/:examId/attempts`,async(r,reply)=>execute(reply,()=>{const p=exam.parse(r.params);return service.operator(ctx(r),p.unitId,p.examId);}));
 app.post(`${base}/exams/:examId/attempts/:id/unlock`,async(r,reply)=>execute(reply,()=>{const p=exam.extend({id:z.uuid()}).parse(r.params),body=z.strictObject({reason:z.string().trim().min(5).max(500)}).parse(r.body);return service.unlock(ctx(r),p.unitId,p.examId,p.id,body.reason);}));
 let running:Promise<unknown>|null=null;let timer:ReturnType<typeof setInterval>|undefined;
 const sweep=()=>{if(!running)running=service.sweep().catch(()=>{app.log.error({event:'EXPIRY_SWEEP_FAILED'},'Expiry sweep will retry');}).finally(()=>{running=null;});};
 app.addHook('onReady',async()=>{sweep();timer=setInterval(sweep,10000);timer.unref();});
 app.addHook('onClose',async()=>{if(timer)clearInterval(timer);if(running)await running;});
}
