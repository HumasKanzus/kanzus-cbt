import Fastify, { type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import fastifyStatic from '@fastify/static';
import cookie from '@fastify/cookie';
import { fileURLToPath } from 'node:url';
import type { Environment } from './config/env.js';
import { registerErrors } from './lib/errors.js';
import { systemRoutes } from './modules/system/system.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { AuthRepository, type Database } from './modules/auth/auth.repository.js';

export async function buildApp(env: Environment, checkDatabase: () => Promise<void>, database?: Database) {
  const app = Fastify({ logger: env.NODE_ENV === 'test' ? false : {
    level: env.LOG_LEVEL,
    redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
    serializers: { req: (request: FastifyRequest) => ({ method: request.method, url: request.url.split('?')[0] ?? '/', hostname: request.hostname, remoteAddress: request.ip }) },
  }, bodyLimit: 1048576, requestTimeout: 10000, trustProxy: env.TRUST_PROXY_LOOPBACK ? ['127.0.0.1', '::1'] : false });
  registerErrors(app);
  // Explicit opt-in for the HTTP-only LAN phase; HTTPS headers remain the default.
  await app.register(helmet, env.HTTP_LAN_MODE ? {
    contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
    hsts: false,
  } : {});
  await app.register(cors, { origin: env.CORS_ORIGINS, credentials: false, methods: ['GET', 'POST', 'PUT', 'PATCH'] });
  await app.register(cookie);
  app.addHook('onSend', async (request, reply) => {
    if (request.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store');
  });
  await systemRoutes(app, checkDatabase);
  if (database) await app.register(async scope => { await authRoutes(scope, new AuthService(new AuthRepository(database), env)); });
  if (env.NODE_ENV === 'production') {
    await app.register(fastifyStatic, {
      root: fileURLToPath(new URL('../../web/dist/', import.meta.url)),
      wildcard: false,
    });
    for (const path of ['/login', '/units', '/dashboard', '/profile', '/settings', '/accounts', '/audit', '/academic/years','/academic/semesters','/academic/classes','/academic/students','/academic/teachers','/academic/subjects','/academic/assignments','/academic/placements','/academic/import','/question-banks','/question-banks/:unitId/:bankId','/exams','/exams/:unitId/:id','/take/:unitId/:id','/proctor/:unitId/:examId','/monitoring','/monitoring/:unitId/:examId','/grading','/grading/:unitId/:examId','/grading/:unitId/:examId/results/:id']) app.get(path, (_request, reply) => reply.sendFile('index.html'));
  }
  return app;
}
