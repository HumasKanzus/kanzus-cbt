import { z } from 'zod';

export const roles = ['SUPER_ADMIN', 'ADMIN_UNIT', 'TEACHER', 'STUDENT'] as const;
export const roleSchema = z.enum(roles);
export type Role = z.infer<typeof roleSchema>;
export const usernameSchema = z.string().trim().toLowerCase().min(3).max(64).regex(/^[a-z0-9][a-z0-9._-]*$/, 'Gunakan huruf, angka, titik, garis bawah atau tanda hubung.');
export const passwordSchema = z.string().min(15, 'Password minimal 15 karakter.').max(128, 'Password maksimal 128 karakter.');
export const loginSchema = z.strictObject({ username: usernameSchema, password: z.string().min(1).max(128) });
export const changePasswordSchema = z.strictObject({ currentPassword: z.string().min(1).max(128), newPassword: passwordSchema });
export const resetPasswordSchema = z.strictObject({ temporaryPassword: passwordSchema });
export const profileSchema = z.strictObject({ displayName: z.string().trim().min(2).max(160) });
export const selectUnitSchema = z.strictObject({ unitId: z.uuid() });
export const unitInputSchema = z.strictObject({ code: z.string().trim().toUpperCase().min(2).max(32).regex(/^[A-Z0-9_-]+$/), name: z.string().trim().min(2).max(160) });
export const membershipInputSchema = z.strictObject({
  unitId: z.uuid(), nis: z.string().trim().min(1).max(64).nullable(),
  assignments: z.array(z.string().trim().min(1).max(160)).max(30).default([]),
});
export const accountFieldsSchema = z.strictObject({
  username: usernameSchema, displayName: z.string().trim().min(2).max(160), role: roleSchema,
  active: z.boolean(), memberships: z.array(membershipInputSchema).max(100),
}).superRefine((value, ctx) => {
  if (new Set(value.memberships.map(m => m.unitId)).size !== value.memberships.length) ctx.addIssue({ code: 'custom', path: ['memberships'], message: 'Unit tidak boleh berulang.' });
  if (value.role !== 'SUPER_ADMIN' && value.memberships.length === 0) ctx.addIssue({ code: 'custom', path: ['memberships'], message: 'Akun harus memiliki minimal satu unit.' });
  for (const [index, member] of value.memberships.entries()) {
    if (value.role === 'STUDENT' && !member.nis) ctx.addIssue({ code: 'custom', path: ['memberships', index, 'nis'], message: 'NIS wajib untuk siswa.' });
    if (value.role !== 'STUDENT' && member.nis !== null) ctx.addIssue({ code: 'custom', path: ['memberships', index, 'nis'], message: 'NIS hanya untuk siswa.' });
    if (value.role !== 'TEACHER' && member.assignments.length > 0) ctx.addIssue({ code: 'custom', path: ['memberships', index, 'assignments'], message: 'Penugasan hanya untuk guru.' });
  }
});
export const createAccountSchema = accountFieldsSchema.safeExtend({ temporaryPassword: passwordSchema });
export type AccountInput = z.infer<typeof accountFieldsSchema>;
export const unitSchema = z.object({ id: z.uuid(), code: z.string(), name: z.string(), active: z.boolean() });
export const publicUserSchema = z.object({ id: z.uuid(), username: z.string(), displayName: z.string(), role: roleSchema, active: z.boolean(), mustChangePassword: z.boolean() });
export const sessionSchema = z.object({ user: publicUserSchema.nullable(), units: z.array(unitSchema), selectedUnitId: z.uuid().nullable(), csrfToken: z.string(), expiresAt: z.iso.datetime() });
export const accountSchema = publicUserSchema.extend({ memberships: z.array(membershipInputSchema) });
export type PublicUser = z.infer<typeof publicUserSchema>;
export type SessionState = z.infer<typeof sessionSchema>;
export type Unit = z.infer<typeof unitSchema>;
export type Account = z.infer<typeof accountSchema>;
