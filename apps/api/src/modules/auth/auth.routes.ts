import {monitoringRoutes} from '../monitoring/monitoring.routes.js';
import {gradingRoutes} from '../grading/grading.routes.js';
import { engineRoutes } from '../engine/engine.routes.js';
import { examRoutes } from '../exams/exams.routes.js';
import { questionRoutes } from '../questions/questions.routes.js';
import { academicRoutes } from '../academic/academic.routes.js';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { accountFieldsSchema, changePasswordSchema, createAccountSchema, loginSchema, profileSchema, resetPasswordSchema, selectUnitSchema, unitInputSchema, usernameSchema } from '@kanzus/shared';
import { HttpError } from '../../lib/http-error.js';
import { AuthService, forbidden, safeUser, tokenHash, type Context } from './auth.service.js';

declare module 'fastify' { interface FastifyRequest { authContext: Context | null } }
export const SESSION_COOKIE = 'kanzus_session';
const idParams = z.strictObject({ id: z.uuid() });
const unitParams = z.strictObject({ unitId: z.uuid() });
const meta = (request: FastifyRequest) => ({ sourceIp: request.ip, requestId: request.id });

export async function authRoutes(app: FastifyInstance, service: AuthService) {
  app.decorateRequest('authContext', null);
  const cookieOptions = { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: service.env.SESSION_COOKIE_SECURE };
  const setSession = (reply: FastifyReply, context: Context) => reply.setCookie(SESSION_COOKIE, context.token, { ...cookieOptions, maxAge: Math.max(0, Math.floor((context.session.expiresAt.getTime() - Date.now()) / 1000)) });
  const currentUser = (request: FastifyRequest, allowChange = false) => service.requireUser(request.authContext, allowChange);
  const manager = (request: FastifyRequest) => { const user = currentUser(request); if (!['SUPER_ADMIN', 'ADMIN_UNIT'].includes(user.role)) throw forbidden(); return user; };
  app.addHook('onRequest', async request => {
    request.authContext = await service.load(request.cookies[SESSION_COOKIE]);
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      const origin = request.headers.origin;
      const expected = `${service.env.SESSION_COOKIE_SECURE ? 'https' : 'http'}://${request.headers.host}`;
      if (typeof origin !== 'string' || origin !== expected) throw new HttpError(403, 'ORIGIN_INVALID', 'Origin permintaan tidak diizinkan.');
      service.verifyCsrf(request.authContext, request.headers['x-csrf-token']);
      if (!request.headers['content-type']?.toLowerCase().startsWith('application/json')) throw new HttpError(415, 'JSON_REQUIRED', 'Gunakan application/json.');
    }
  });
  app.get('/api/auth/session', async (request, reply) => {
    z.strictObject({}).parse(request.query);
    let context = request.authContext;
    if (!context) {
      if (!(await service.repo.takeAttempt(tokenHash(`anonymous:${request.ip}`), service.env.AUTH_SESSION_IP_LIMIT))) throw new HttpError(429, 'RATE_LIMITED', 'Terlalu banyak permintaan sesi. Coba lagi nanti.');
      context = await service.mint(service.repo, null);
      setSession(reply, context);
    }
    return service.state(context);
  });
  app.post('/api/auth/login', async (request, reply) => {
    const context = request.authContext!;
    if (context.user) throw new HttpError(409, 'ALREADY_AUTHENTICATED', 'Logout sebelum menggunakan akun lain.');
    const next = await service.login(context, loginSchema.parse(request.body), meta(request));
    setSession(reply, next);
    return service.state(next);
  });
  app.post('/api/auth/logout', async (request, reply) => {
    z.strictObject({}).parse(request.body);
    await service.logout(request.authContext!, meta(request));
    reply.clearCookie(SESSION_COOKIE, cookieOptions);
    return reply.code(204).send();
  });
  app.post('/api/auth/select-unit', async request => {
    const user = currentUser(request);
    const { unitId } = selectUnitSchema.parse(request.body);
    await service.requireUnit(user, unitId);
    await service.repo.selectUnit(request.authContext!.session.tokenHash, unitId);
    request.authContext!.session.selectedUnitId = unitId;
    return service.state(request.authContext!);
  });
  app.get('/api/auth/me', async request => {
    currentUser(request, true);
    return service.state(request.authContext!);
  });
  app.patch('/api/auth/profile', async request => {
    const user = currentUser(request);
    const input = profileSchema.parse(request.body);
    await service.repo.transaction(async repo => {
      const fresh = await repo.userById(user.id);
      if (!fresh?.active || fresh.mustChangePassword) throw forbidden();
      await repo.updateUser(user.id, input);
      await repo.audit({ ...meta(request), actorId: user.id, targetUserId: user.id, event: 'PROFILE_CHANGED', outcome: 'SUCCESS' });
    });
    return { user: safeUser((await service.repo.userById(user.id))!) };
  });
  app.post('/api/auth/change-password', async (request, reply) => {
    const user = currentUser(request, true);
    if (!(await service.repo.takeAttempt(tokenHash(`password-change:${user.id}`), 10))) throw new HttpError(429, 'RATE_LIMITED', 'Terlalu banyak percobaan. Coba lagi setelah 15 menit.');
    const input = changePasswordSchema.parse(request.body);
    const next = await service.changePassword(request.authContext!, input.currentPassword, input.newPassword, meta(request));
    setSession(reply, next);
    return service.state(next);
  });
  app.get('/api/units', async request => ({ units: await service.units(currentUser(request)) }));
  app.post('/api/units', async (request, reply) => {
    const user = currentUser(request);
    if (user.role !== 'SUPER_ADMIN') throw forbidden();
    const input = unitInputSchema.parse(request.body);
    const unit = await service.repo.transaction(async repo => {
      const fresh = await repo.userById(user.id);
      if (!fresh?.active || fresh.role !== 'SUPER_ADMIN' || fresh.mustChangePassword) throw forbidden();
      const created = await repo.insertUnit(input);
      await repo.audit({ ...meta(request), actorId: user.id, unitId: created.id, event: 'UNIT_CREATED', outcome: 'SUCCESS' });
      return created;
    });
    return reply.code(201).send({ unit });
  });
  app.get('/api/units/:unitId/me', async request => {
    const user = currentUser(request);
    const { unitId } = unitParams.parse(request.params);
    const unit = await service.requireUnit(user, unitId);
    const membership = (await service.repo.userMemberships(user.id)).find(m => m.unitId === unitId);
    return { unit, user: safeUser(user), nis: membership?.nis ?? null, assignments: user.role === 'TEACHER' ? membership?.assignments ?? [] : [] };
  });
  app.get('/api/accounts', async request => {
    const actor = manager(request);
    const query = z.strictObject({ after: usernameSchema.optional() }).parse(request.query);
    const rows = await service.repo.allUsers(query.after);
    const page = rows.slice(0, 50);
    const accounts = [];
    for (const target of page) {
      if (target.id === actor.id) continue;
      try { await service.canManage(service.repo, actor, target); }
      catch (error) { if (error instanceof HttpError && error.statusCode === 403) continue; throw error; }
      accounts.push({ ...safeUser(target), memberships: (await service.repo.userMemberships(target.id)).map(m => ({ unitId: m.unitId, nis: m.nis, assignments: m.assignments })) });
    }
    return { accounts, nextCursor: rows.length > 50 ? page.at(-1)!.username : null };
  });
  app.get('/api/accounts/:id', async request => {
    const actor = manager(request);
    const { id } = idParams.parse(request.params);
    const target = await service.repo.userById(id);
    if (!target) throw forbidden();
    await service.canManage(service.repo, actor, target);
    return { account: { ...safeUser(target), memberships: (await service.repo.userMemberships(id)).map(m => ({ unitId: m.unitId, nis: m.nis, assignments: m.assignments })) } };
  });
  app.post('/api/accounts', async (request, reply) => {
    const actor = manager(request);
    const input = createAccountSchema.parse(request.body);
    const id = await service.createAccount(actor, input, meta(request));
    return reply.code(201).send({ id });
  });
  app.put('/api/accounts/:id', async request => {
    const actor = manager(request);
    const { id } = idParams.parse(request.params);
    await service.updateAccount(actor, id, accountFieldsSchema.parse(request.body), meta(request));
    return { success: true };
  });
  app.post('/api/accounts/:id/reset-password', async request => {
    const actor = manager(request);
    const { id } = idParams.parse(request.params);
    const { temporaryPassword } = resetPasswordSchema.parse(request.body);
    await service.resetPassword(actor, id, temporaryPassword, meta(request));
    return { success: true };
  });
  app.get('/api/audit', async request => {
    const actor = manager(request);
    const query = z.strictObject({ before: z.iso.datetime().optional() }).parse(request.query);
    const ids = actor.role === 'SUPER_ADMIN' ? null : (await service.units(actor)).map(u => u.id);
    if (ids?.length === 0) return { entries: [] };
    return { entries: await service.repo.logs(ids, query.before ? new Date(query.before) : undefined) };
  });
  await academicRoutes(app, service);
  await questionRoutes(app, service);
  await examRoutes(app, service);
  await engineRoutes(app, service);
  await gradingRoutes(app, service);
  await monitoringRoutes(app, service);
}
