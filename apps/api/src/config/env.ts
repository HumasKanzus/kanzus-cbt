import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

config({ path: fileURLToPath(new URL('../../../../.env', import.meta.url)), quiet: true });
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  TRUST_PROXY_LOOPBACK: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  HTTP_LAN_MODE: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  SESSION_COOKIE_SECURE: z.enum(['true', 'false']).default('true').transform(value => value === 'true'),
  AUTH_LOGIN_IP_LIMIT: z.coerce.number().int().min(50).max(3000).default(600),
  AUTH_SESSION_IP_LIMIT: z.coerce.number().int().min(120).max(3000).default(600),
  SESSION_HOURS: z.coerce.number().int().min(1).max(24).default(8),
  DATABASE_URL: z.url().refine(value => /^postgres(ql)?:\/\//.test(value), 'Gunakan URL PostgreSQL'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://127.0.0.1:5173').transform(value => value.split(',').map(item => item.trim()).filter(Boolean)).pipe(z.array(z.url()).min(1)),
}).superRefine((value, ctx) => {
  if(value.TRUST_PROXY_LOOPBACK&&(!['127.0.0.1','::1'].includes(value.HOST)||value.HTTP_LAN_MODE||!value.SESSION_COOKIE_SECURE))ctx.addIssue({code:'custom',path:['TRUST_PROXY_LOOPBACK'],message:'Trusted proxy memerlukan loopback bind dan mode HTTPS/Secure cookie.'});
  if (!value.SESSION_COOKIE_SECURE && !value.HTTP_LAN_MODE) ctx.addIssue({ code: 'custom', path: ['SESSION_COOKIE_SECURE'], message: 'Cookie non-Secure hanya diizinkan dalam mode HTTP LAN eksplisit.' });
});
export type Environment = z.infer<typeof envSchema>;
export function readEnvironment(): Environment {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    // Never print input values: DATABASE_URL contains credentials.
    throw new Error(`Environment tidak valid: ${result.error.issues.map(issue => issue.path.join('.')).join(', ')}. Periksa .env.`);
  }
  return result.data;
}
