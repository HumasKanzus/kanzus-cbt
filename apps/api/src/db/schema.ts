import { pgTable, pgEnum, uuid, varchar, timestamp, boolean, text, integer, jsonb, primaryKey, uniqueIndex, index, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const educationUnits = pgTable('education_units', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: varchar('code', { length: 32 }).notNull().unique(),
  name: varchar('name', { length: 160 }).notNull(),
  active: boolean('active').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const userRole = pgEnum('user_role', ['SUPER_ADMIN', 'ADMIN_UNIT', 'TEACHER', 'STUDENT']);
export const users = pgTable('auth_users', {
  id: uuid('id').defaultRandom().primaryKey(),
  username: varchar('username', { length: 64 }).notNull().unique(),
  displayName: varchar('display_name', { length: 160 }).notNull(),
  passwordHash: text('password_hash').notNull(),
  role: userRole('role').notNull(),
  active: boolean('active').default(true).notNull(),
  mustChangePassword: boolean('must_change_password').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, table => [check('auth_users_username_normalized', sql`${table.username} = lower(${table.username})`)]);

export const memberships = pgTable('auth_memberships', {
  userId: uuid('user_id').notNull().references(() => users.id),
  unitId: uuid('unit_id').notNull().references(() => educationUnits.id),
  nis: varchar('nis', { length: 64 }),
  assignments: jsonb('assignments').$type<string[]>().default([]).notNull(),
  active: boolean('active').default(true).notNull(),
}, table => [primaryKey({ columns: [table.userId, table.unitId] }), uniqueIndex('auth_memberships_unit_nis_unique').on(table.unitId, table.nis).where(sql`${table.nis} is not null`), index('auth_memberships_unit_idx').on(table.unitId)]);

export const sessions = pgTable('auth_sessions', {
  tokenHash: varchar('token_hash', { length: 64 }).primaryKey(),
  userId: uuid('user_id').references(() => users.id),
  selectedUnitId: uuid('selected_unit_id').references(() => educationUnits.id),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, table => [index('auth_sessions_user_idx').on(table.userId), index('auth_sessions_expiry_idx').on(table.expiresAt)]);

export const authThrottle = pgTable('auth_throttle', {
  key: varchar('key', { length: 64 }).primaryKey(),
  attempts: integer('attempts').notNull(),
  windowEnd: timestamp('window_end', { withTimezone: true }).notNull(),
});
export const auditLogs = pgTable('auth_audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorId: uuid('actor_id').references(() => users.id),
  targetUserId: uuid('target_user_id').references(() => users.id),
  unitId: uuid('unit_id').references(() => educationUnits.id),
  event: varchar('event', { length: 64 }).notNull(),
  outcome: varchar('outcome', { length: 16 }).notNull(),
  sourceIp: varchar('source_ip', { length: 64 }).notNull(),
  requestId: varchar('request_id', { length: 128 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, table => [index('auth_audit_unit_time_idx').on(table.unitId, table.createdAt)]);
