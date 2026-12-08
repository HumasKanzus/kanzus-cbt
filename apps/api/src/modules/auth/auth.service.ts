import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { AccountInput, PublicUser, SessionState } from '@kanzus/shared';
import type { Environment } from '../../config/env.js';
import { HttpError } from '../../lib/http-error.js';
import { AuthRepository, type SessionRow, type UserRow } from './auth.repository.js';
import { dummyPasswordHash, hashPassword, verifyPassword } from './password.js';

export const tokenHash = (value: string) => createHash('sha256').update(value).digest('hex');
export const csrfToken = (token: string) => createHmac('sha256', token).update('kanzus-csrf-v1').digest('hex');
export const safeUser = (user: UserRow): PublicUser => ({ id: user.id, username: user.username, displayName: user.displayName, role: user.role, active: user.active, mustChangePassword: user.mustChangePassword });
export type Context = { token: string; session: SessionRow; user: UserRow | null };
export type RequestMeta = { sourceIp: string; requestId: string };
export const forbidden = () => new HttpError(403, 'FORBIDDEN', 'Akses tidak diizinkan.');

export class AuthService {
  constructor(readonly repo: AuthRepository, readonly env: Environment) {}
  async load(token: string | undefined): Promise<Context | null> {
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
    const session = await this.repo.session(tokenHash(token));
    if (!session) return null;
    const user = session.userId ? await this.repo.userById(session.userId) : null;
    if (session.userId && (!user || !user.active)) { await this.repo.deleteSession(session.tokenHash); return null; }
    return { token, session, user: user ?? null };
  }
  async mint(repo: AuthRepository, userId: string | null, selectedUnitId: string | null = null): Promise<Context> {
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + (userId ? this.env.SESSION_HOURS * 3600000 : 15 * 60000));
    const session = await repo.insertSession({ tokenHash: tokenHash(token), userId, selectedUnitId, expiresAt });
    return { token, session, user: userId ? (await repo.userById(userId))! : null };
  }
  async units(user: UserRow) {
    const all = (await this.repo.allUnits()).filter(u => u.active);
    if (user.role === 'SUPER_ADMIN') return all;
    const ids = new Set((await this.repo.userMemberships(user.id)).map(m => m.unitId));
    return all.filter(u => ids.has(u.id));
  }
  async state(context: Context): Promise<SessionState> {
    const units = context.user ? await this.units(context.user) : [];
    return { user: context.user ? safeUser(context.user) : null, units, selectedUnitId: units.some(u => u.id === context.session.selectedUnitId) ? context.session.selectedUnitId : null, csrfToken: csrfToken(context.token), expiresAt: context.session.expiresAt.toISOString() };
  }
  verifyCsrf(context: Context | null, supplied: unknown) {
    if (!context || typeof supplied !== 'string' || !/^[a-f0-9]{64}$/.test(supplied) || !timingSafeEqual(Buffer.from(supplied, 'hex'), Buffer.from(csrfToken(context.token), 'hex'))) throw new HttpError(403, 'CSRF_INVALID', 'Sesi formulir tidak valid. Muat ulang halaman.');
  }
  requireUser(context: Context | null, allowPasswordChange = false): UserRow {
    if (!context?.user) throw new HttpError(401, 'UNAUTHENTICATED', 'Silakan login.');
    if (!allowPasswordChange && context.user.mustChangePassword) throw new HttpError(403, 'PASSWORD_CHANGE_REQUIRED', 'Ganti password sementara terlebih dahulu.');
    return context.user;
  }
  async requireUnit(user: UserRow, unitId: string) {
    const unit = (await this.units(user)).find(u => u.id === unitId);
    if (!unit) throw forbidden();
    return unit;
  }
  async login(context: Context, input: { username: string; password: string }, meta: RequestMeta): Promise<Context> {
    const ipAllowed = await this.repo.takeAttempt(tokenHash(`login-ip:${meta.sourceIp}`), this.env.AUTH_LOGIN_IP_LIMIT);
    const accountAllowed = await this.repo.takeAttempt(tokenHash(`login-name:${input.username}`), 10);
    if (!ipAllowed || !accountAllowed) {
      await this.repo.audit({ ...meta, event: 'LOGIN_RATE_LIMITED', outcome: 'DENIED' });
      throw new HttpError(429, 'RATE_LIMITED', 'Terlalu banyak percobaan. Coba lagi setelah 15 menit.');
    }
    const candidate = await this.repo.userByUsername(input.username);
    const valid = await verifyPassword(input.password, candidate?.passwordHash ?? await dummyPasswordHash());
    return this.repo.transaction(async repo => {
      const fresh = candidate ? await repo.userById(candidate.id) : undefined;
      if (!valid || !fresh?.active || fresh.passwordHash !== candidate?.passwordHash) {
        // Audit outside a failing transaction so denied events are persisted.
        return { denied: true as const };
      }
      await repo.deleteSession(context.session.tokenHash);
      const units = await new AuthService(repo, this.env).units(fresh);
      const next = await this.mint(repo, fresh.id, units.length === 1 ? units[0]!.id : null);
      await repo.audit({ ...meta, actorId: fresh.id, targetUserId: fresh.id, event: 'LOGIN', outcome: 'SUCCESS' });
      return { next };
    }).then(async result => {
      if ('denied' in result) {
        await this.repo.audit({ ...meta, event: 'LOGIN_FAILED', outcome: 'DENIED' });
        throw new HttpError(401, 'INVALID_CREDENTIALS', 'Username atau password tidak valid.');
      }
      return result.next;
    });
  }
  async logout(context: Context, meta: RequestMeta) {
    await this.repo.transaction(async repo => {
      await repo.deleteSession(context.session.tokenHash);
      await repo.audit({ ...meta, actorId: context.user?.id ?? null, event: 'LOGOUT', outcome: 'SUCCESS' });
    });
  }
  async changePassword(context: Context, currentPassword: string, newPassword: string, meta: RequestMeta) {
    const user = this.requireUser(context, true);
    if (!(await verifyPassword(currentPassword, user.passwordHash))) throw new HttpError(400, 'CURRENT_PASSWORD_INVALID', 'Password saat ini tidak valid.');
    if (await verifyPassword(newPassword, user.passwordHash)) throw new HttpError(400, 'PASSWORD_UNCHANGED', 'Gunakan password baru yang berbeda.');
    const passwordHash = await hashPassword(newPassword);
    return this.repo.transaction(async repo => {
      const current = await repo.userById(user.id);
      if (!current?.active || current.passwordHash !== user.passwordHash) throw new HttpError(401, 'UNAUTHENTICATED', 'Sesi telah berubah. Login ulang.');
      await repo.updateUser(user.id, { passwordHash, mustChangePassword: false });
      await repo.revokeUserSessions(user.id);
      const next = await this.mint(repo, user.id, context.session.selectedUnitId);
      await repo.audit({ ...meta, actorId: user.id, targetUserId: user.id, event: 'PASSWORD_CHANGED', outcome: 'SUCCESS' });
      return next;
    });
  }
  async canManage(repo: AuthRepository, actor: UserRow, target: UserRow, proposed?: AccountInput) {
    const freshActor = await repo.userById(actor.id);
    if (!freshActor?.active || freshActor.mustChangePassword) throw forbidden();
    if (actor.id === target.id) throw forbidden();
    if (freshActor.role === 'SUPER_ADMIN') return;
    if (freshActor.role !== 'ADMIN_UNIT' || !['TEACHER', 'STUDENT'].includes(target.role) || (proposed && !['TEACHER', 'STUDENT'].includes(proposed.role))) throw forbidden();
    const allowed = new Set((await new AuthService(repo, this.env).units(freshActor)).map(u => u.id));
    const memberships = await repo.userMemberships(target.id);
    if (memberships.length === 0 || memberships.some(m => !allowed.has(m.unitId)) || proposed?.memberships.some(m => !allowed.has(m.unitId))) throw forbidden();
  }
  async validateMemberships(repo: AuthRepository, actor: UserRow, input: AccountInput) {
    if (!['SUPER_ADMIN', 'ADMIN_UNIT'].includes(actor.role)) throw forbidden();
    if (actor.role === 'ADMIN_UNIT' && !['TEACHER', 'STUDENT'].includes(input.role)) throw forbidden();
    const units = await new AuthService(repo, this.env).units(actor);
    if (input.memberships.some(m => !units.some(u => u.id === m.unitId))) throw forbidden();
  }
  async createAccount(actor: UserRow, input: AccountInput & { temporaryPassword: string }, meta: RequestMeta) {
    const passwordHash = await hashPassword(input.temporaryPassword);
    return this.repo.transaction(repo => this.createAccountIn(repo, actor, input, passwordHash, meta));
  }
  async createAccountIn(repo: AuthRepository, actor: UserRow, input: AccountInput, passwordHash: string, meta: RequestMeta) {
    const fresh = await repo.userById(actor.id);
    if (!fresh?.active || fresh.mustChangePassword) throw forbidden();
    await this.validateMemberships(repo, fresh, input);
    const target = await repo.insertUser({ username: input.username, displayName: input.displayName, role: input.role, active: input.active, passwordHash, mustChangePassword: true });
    await repo.replaceMemberships(target.id, input.memberships);
    await this.auditAccount(repo, fresh.id, target.id, input.memberships.map(m => m.unitId), 'ACCOUNT_CREATED', meta);
    return target.id;
  }
  async updateAccount(actor: UserRow, targetId: string, input: AccountInput, meta: RequestMeta) {
    return this.repo.transaction(async repo => {
      const target = await repo.userById(targetId);
      if (!target) throw forbidden();
      await this.canManage(repo, actor, target, input);
      await this.validateMemberships(repo, (await repo.userById(actor.id))!, input);
      if (target.role === 'SUPER_ADMIN' && target.active && (!input.active || input.role !== 'SUPER_ADMIN') && (await repo.activeSuperAdmins()).length <= 1) throw new HttpError(409, 'LAST_SUPER_ADMIN', 'Super Admin aktif terakhir harus dipertahankan.');
      const old = await repo.userMemberships(target.id);
      await repo.updateUser(target.id, { username: input.username, displayName: input.displayName, role: input.role, active: input.active });
      await repo.replaceMemberships(target.id, input.memberships);
      await repo.revokeUserSessions(target.id);
      await this.auditAccount(repo, actor.id, target.id, [...new Set([...old.map(m => m.unitId), ...input.memberships.map(m => m.unitId)])], 'ACCOUNT_UPDATED', meta);
    });
  }
  async resetPassword(actor: UserRow, targetId: string, password: string, meta: RequestMeta) {
    const passwordHash = await hashPassword(password);
    await this.repo.transaction(async repo => {
      const target = await repo.userById(targetId);
      if (!target) throw forbidden();
      await this.canManage(repo, actor, target);
      await repo.updateUser(target.id, { passwordHash, mustChangePassword: true });
      await repo.revokeUserSessions(target.id);
      await this.auditAccount(repo, actor.id, target.id, (await repo.userMemberships(target.id)).map(m => m.unitId), 'PASSWORD_RESET', meta);
    });
  }
  async auditAccount(repo: AuthRepository, actorId: string, targetUserId: string, unitIds: string[], event: string, meta: RequestMeta) {
    for (const unitId of unitIds.length ? unitIds : [null]) await repo.audit({ ...meta, actorId, targetUserId, unitId, event, outcome: 'SUCCESS' });
  }
}
