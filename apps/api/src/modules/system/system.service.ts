import type { ReadinessResponse } from '@kanzus/shared';

export async function getReadiness(checkDatabase: () => Promise<void>): Promise<ReadinessResponse> {
  try {
    await checkDatabase();
    return { service: 'kanzus-api', status: 'ready', database: 'connected', timestamp: new Date().toISOString() };
  } catch {
    return { service: 'kanzus-api', status: 'not_ready', database: 'unavailable', timestamp: new Date().toISOString() };
  }
}
