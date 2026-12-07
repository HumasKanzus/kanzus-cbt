import type { FastifyInstance } from 'fastify';
import type { HealthResponse } from '@kanzus/shared';
import { z } from 'zod';
import { getReadiness } from './system.service.js';

export async function systemRoutes(app: FastifyInstance, checkDatabase: () => Promise<void>) {
  app.get('/api/health', async (request): Promise<HealthResponse> => {
    z.strictObject({}).parse(request.query);
    return { service: 'kanzus-api', status: 'ok', timestamp: new Date().toISOString() };
  });
  app.get('/api/ready', async (request, reply) => {
    z.strictObject({}).parse(request.query);
    const status = await getReadiness(checkDatabase);
    return reply.code(status.status === 'ready' ? 200 : 503).send(status);
  });
}
