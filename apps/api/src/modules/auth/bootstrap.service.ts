import { profileSchema, usernameSchema, passwordSchema } from '@kanzus/shared';
import { AuthRepository } from './auth.repository.js';
import { hashPassword } from './password.js';
import { HttpError } from '../../lib/http-error.js';

export async function bootstrapAdmin(repo: AuthRepository, input: { username: string; displayName: string; password: string }) {
  const username = usernameSchema.parse(input.username);
  const displayName = profileSchema.shape.displayName.parse(input.displayName);
  const password = passwordSchema.parse(input.password);
  if ((await repo.activeSuperAdmins()).length) throw new HttpError(409, 'ADMIN_EXISTS', 'Super Admin aktif sudah ada.');
  const passwordHash = await hashPassword(password);
  return repo.transaction(async tx => {
    if ((await tx.activeSuperAdmins()).length) throw new HttpError(409, 'ADMIN_EXISTS', 'Super Admin aktif sudah ada.');
    const user = await tx.insertUser({ username, displayName, passwordHash, role: 'SUPER_ADMIN', mustChangePassword: false });
    await tx.audit({ actorId: user.id, targetUserId: user.id, event: 'BOOTSTRAP_ADMIN', outcome: 'SUCCESS', sourceIp: 'local-cli', requestId: 'bootstrap-cli' });
    return user.id;
  });
}
