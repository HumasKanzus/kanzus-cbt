import type { FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { HttpError } from './http-error.js';

export function registerErrors(app: FastifyInstance) {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError && ['AUTH_BUSY','RATE_LIMITED'].includes(error.code)) reply.header('Retry-After', error.code==='AUTH_BUSY'?'2':'900');
    if (error instanceof HttpError) return reply.code(error.statusCode).send({ error: { code: error.code, message: error.message, requestId: request.id } });
    const cause = error instanceof Error && 'cause' in error ? error.cause : error;
    if (typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === '23505') return reply.code(409).send({ error: { code: 'CONFLICT', message: 'Username, NIS, kode/nama akademik, atau relasi sudah digunakan dalam lingkupnya.', requestId: request.id } });
    if (typeof cause === 'object' && cause !== null && 'code' in cause && ['23503','23514'].includes(String(cause.code))) return reply.code(400).send({error:{code:'RELATION_INVALID',message:'Relasi masih digunakan atau tidak sesuai. Nonaktifkan tanpa mengubah histori.',requestId:request.id}});
    const suppliedStatus = error instanceof Error && 'statusCode' in error && typeof error.statusCode === 'number' ? error.statusCode : 500;
    const status = error instanceof ZodError ? 400 : suppliedStatus >= 400 && suppliedStatus < 500 ? suppliedStatus : 500;
    const code = status === 400 ? 'VALIDATION_ERROR' : status === 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR';
    // Avoid logging request bodies, database URLs or raw driver errors.
    if (status === 500) request.log.error({ requestId: request.id, errorType: error instanceof Error ? error.name : 'UnknownError' }, 'Request failed');
    return reply.code(status).send({ error: { code, message: status === 400 ? 'Permintaan tidak valid.' : status === 500 ? 'Terjadi kesalahan pada server.' : 'Permintaan ditolak.', requestId: request.id } });
  });
  app.setNotFoundHandler((request, reply) => reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Endpoint tidak ditemukan.', requestId: request.id } }));
}
