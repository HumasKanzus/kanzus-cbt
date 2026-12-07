import { healthSchema, readinessSchema } from '@kanzus/shared';
import type { HealthResponse, ReadinessResponse } from '@kanzus/shared';

export type SystemStatus = { api: HealthResponse | null; database: ReadinessResponse | null };
async function request(path: string, signal: AbortSignal) {
  const response = await fetch(path, { signal, cache: 'no-store', headers: { Accept: 'application/json' } });
  if (!response.ok && !(path === '/api/ready' && response.status === 503)) throw new Error('Status sistem tidak dapat diperiksa.');
  return response.json() as Promise<unknown>;
}
export async function fetchSystemStatus(signal: AbortSignal): Promise<SystemStatus> {
  const [api, database] = await Promise.allSettled([
    request('/api/health', signal).then(data => healthSchema.parse(data)),
    request('/api/ready', signal).then(data => readinessSchema.parse(data)),
  ]);
  return { api: api.status === 'fulfilled' ? api.value : null, database: database.status === 'fulfilled' ? database.value : null };
}
