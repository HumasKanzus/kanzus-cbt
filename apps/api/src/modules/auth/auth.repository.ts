import { and, asc, desc, eq, gt, inArray, lt, sql } from 'drizzle-orm';
import type { createDatabase } from '../../db/client.js';
import { auditLogs, authThrottle, educationUnits, memberships, sessions, users } from '../../db/schema.js';

export type Database = ReturnType<typeof createDatabase>['db'];
type Executor = Pick<Database, 'select' | 'insert' | 'update' | 'delete' | 'execute' | 'transaction'>;
export type UserRow = typeof users.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
export type AuditInput = Omit<typeof auditLogs.$inferInsert, 'id' | 'createdAt'>;

export class AuthRepository {
  constructor(readonly db: Executor) {}
  async transaction<T>(work: (repo: AuthRepository) => Promise<T>): Promise<T> {
    return this.db.transaction(async tx => {
      // Serialize auth/account changes across server processes; no in-memory role cache.
      await tx.execute(sql`select pg_advisory_xact_lock(714132001)`);
      return work(new AuthRepository(tx));
    });
  }
  async userById(id: string) { return (await this.db.select().from(users).where(eq(users.id, id)))[0]; }
  async userByUsername(username: string) { return (await this.db.select().from(users).where(eq(users.username, username)))[0]; }
  async allUsers(after?: string) { return this.db.select().from(users).where(after ? gt(users.username, after) : undefined).orderBy(asc(users.username)).limit(51); }
  async activeSuperAdmins() { return this.db.select({ id: users.id }).from(users).where(and(eq(users.role, 'SUPER_ADMIN'), eq(users.active, true))); }
  async insertUser(value: typeof users.$inferInsert) { return (await this.db.insert(users).values(value).returning())[0]!; }
  async updateUser(id: string, value: Partial<Omit<typeof users.$inferInsert, 'id' | 'createdAt'>>) { return (await this.db.update(users).set({ ...value, updatedAt: new Date() }).where(eq(users.id, id)).returning())[0]!; }
  async userMemberships(userId: string) { return this.db.select().from(memberships).where(and(eq(memberships.userId, userId), eq(memberships.active, true))); }
  async allUnits() { return this.db.select().from(educationUnits).orderBy(asc(educationUnits.code)); }
  async insertUnit(value: typeof educationUnits.$inferInsert) { return (await this.db.insert(educationUnits).values(value).returning())[0]!; }
  async replaceMemberships(userId: string, values: Array<{ unitId: string; nis: string | null; assignments: string[] }>) {
    await this.db.update(memberships).set({ active: false }).where(eq(memberships.userId, userId));
    for (const value of values) {
      await this.db.insert(memberships).values({ ...value, userId, active: true }).onConflictDoUpdate({ target: [memberships.userId, memberships.unitId], set: { nis: value.nis, assignments: value.assignments, active: true } });
    }
  }
  async session(hash: string) { return (await this.db.select().from(sessions).where(and(eq(sessions.tokenHash, hash), gt(sessions.expiresAt, new Date()))))[0]; }
  async insertSession(value: typeof sessions.$inferInsert) {
    await this.db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
    return (await this.db.insert(sessions).values(value).returning())[0]!;
  }
  async deleteSession(hash: string) { await this.db.delete(sessions).where(eq(sessions.tokenHash, hash)); }
  async revokeUserSessions(userId: string) { await this.db.delete(sessions).where(eq(sessions.userId, userId)); }
  async selectUnit(hash: string, unitId: string) { await this.db.update(sessions).set({ selectedUnitId: unitId }).where(eq(sessions.tokenHash, hash)); }
  async takeAttempt(key: string, limit: number): Promise<boolean> {
    const end = new Date(Date.now() + 15 * 60 * 1000);
    const row = (await this.db.insert(authThrottle).values({ key, attempts: 1, windowEnd: end }).onConflictDoUpdate({
      target: authThrottle.key,
      set: { attempts: sql`case when ${authThrottle.windowEnd} <= now() then 1 else ${authThrottle.attempts} + 1 end`, windowEnd: sql`case when ${authThrottle.windowEnd} <= now() then ${end} else ${authThrottle.windowEnd} end` },
    }).returning())[0]!;
    return row.attempts <= limit;
  }
  async audit(value: AuditInput) { await this.db.insert(auditLogs).values(value); }
  async logs(unitIds: string[] | null, before?: Date) {
    return this.db.select().from(auditLogs).where(and(
      unitIds ? inArray(auditLogs.unitId, unitIds) : undefined,
      before ? lt(auditLogs.createdAt, before) : undefined,
    )).orderBy(desc(auditLogs.createdAt), desc(auditLogs.id)).limit(100);
  }
}
