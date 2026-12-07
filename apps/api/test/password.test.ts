import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { hashPassword, verifyPassword } from '../src/modules/auth/password.js';

test('scrypt uses independent salts and verifies without plaintext storage', async () => {
  const password = randomBytes(24).toString('hex');
  const first = await hashPassword(password); const second = await hashPassword(password);
  assert.notEqual(first, second);
  assert.ok(!first.includes(password));
  assert.equal(await verifyPassword(password, first), true);
  assert.equal(await verifyPassword('different-password-value', first), false);
});
test('malformed or attacker-amplified password hash parameters are rejected', async () => {
  assert.equal(await verifyPassword('test', 'plaintext'), false);
  assert.equal(await verifyPassword('test', `scrypt$999999999$8$1$${'a'.repeat(32)}$${'b'.repeat(128)}`), false);
});
