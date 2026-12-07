import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { academicKindSchema } from '@kanzus/shared';
import type { AuthService } from '../auth/auth.service.js';
import { AcademicService } from './academic.service.js';
import { AcademicExcel,template } from './academic.excel.js';
const params=z.strictObject({unitId:z.uuid()});
const entity=z.strictObject({unitId:z.uuid(),kind:academicKindSchema});
export async function academicRoutes(app:FastifyInstance,auth:AuthService) {
  const service=new AcademicService(auth);const excel=new AcademicExcel(service);
  app.get('/api/academic/:unitId/summary',async request=>service.summary(auth.requireUser(request.authContext),params.parse(request.params).unitId));
  app.get('/api/academic/:unitId/me',async request=>{
    const actor=auth.requireUser(request.authContext);const unit=params.parse(request.params).unitId;
    return {placements:actor.role==='STUDENT'?await service.list(actor,unit,'placements'):[],assignments:actor.role==='TEACHER'?await service.list(actor,unit,'assignments'):[]};
  });
  for(const [path,role] of [['students','STUDENT'],['teachers','TEACHER']] as const){
    app.get(`/api/academic/:unitId/${path}`,async request=>{const q=z.strictObject({year_id:z.uuid().optional()}).parse(request.query);return{items:await service.people(auth.requireUser(request.authContext),params.parse(request.params).unitId,role,q.year_id)};});
    app.post(`/api/academic/:unitId/${path}`,async(request,reply)=>reply.code(201).send(await service.person(auth.requireUser(request.authContext),params.parse(request.params).unitId,role,request.body,{sourceIp:request.ip,requestId:request.id})));
    app.put(`/api/academic/:unitId/${path}/:id`,async request=>{const p=params.extend({id:z.uuid()}).parse(request.params);return service.person(auth.requireUser(request.authContext),p.unitId,role,request.body,{sourceIp:request.ip,requestId:request.id},p.id);});
  }
  app.get('/api/academic/:unitId/import/template/:kind',async(request,reply)=>{
    const p=params.extend({kind:z.enum(['students','teachers'])}).parse(request.params);const actor=auth.requireUser(request.authContext);await service.scope(auth.repo,actor,p.unitId,true);
    return reply.header('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').header('Content-Disposition',`attachment; filename="template-${p.kind}.xlsx"`).send(await template(p.kind));
  });
  app.post('/api/academic/:unitId/import/preview',async request=>excel.preview(auth.requireUser(request.authContext),params.parse(request.params).unitId,request.body));
  app.post('/api/academic/:unitId/import/confirm',async request=>excel.commit(auth.requireUser(request.authContext),params.parse(request.params).unitId,request.body,{sourceIp:request.ip,requestId:request.id}));
  app.get('/api/academic/:unitId/:kind',async request=>{const p=entity.parse(request.params);return {items:await service.list(auth.requireUser(request.authContext),p.unitId,p.kind)};});
  app.post('/api/academic/:unitId/:kind',async(request,reply)=>{const p=entity.parse(request.params);return reply.code(201).send(await service.save(auth.requireUser(request.authContext),p.unitId,p.kind,request.body,{sourceIp:request.ip,requestId:request.id}));});
  app.put('/api/academic/:unitId/:kind/:id',async request=>{const p=entity.extend({id:z.uuid()}).parse(request.params);return service.save(auth.requireUser(request.authContext),p.unitId,p.kind,request.body,{sourceIp:request.ip,requestId:request.id},p.id);});
}
