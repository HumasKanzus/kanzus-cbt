import { z } from 'zod';
export * from './auth.js';

export const healthSchema = z.object({
  service: z.literal('kanzus-api'),
  status: z.literal('ok'),
  timestamp: z.iso.datetime(),
});
export const readinessSchema = z.object({
  service: z.literal('kanzus-api'),
  status: z.enum(['ready', 'not_ready']),
  database: z.enum(['connected', 'unavailable']),
  timestamp: z.iso.datetime(),
});
export const apiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string(), requestId: z.string() }),
});
export type HealthResponse = z.infer<typeof healthSchema>;
export type ReadinessResponse = z.infer<typeof readinessSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;

export * from "./academic.js";
export * from './questions.js';
export * from './exams.js';
export * from './engine.js';
export * from './grading.js';
export * from './monitoring.js';
