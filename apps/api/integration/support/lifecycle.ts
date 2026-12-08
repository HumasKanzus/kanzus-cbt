import { randomBytes } from 'node:crypto';
export const newFixtureSchema = () => `phase1_test_${randomBytes(16).toString('hex')}`;
export function fixtureIdentifier(schema: string) {
  if (!/^phase1_test_[a-f0-9]{32}$/.test(schema)) throw new Error('Unsafe fixture identifier');
  return `"${schema}"`;
}
export class Cleanup {
  private steps: Array<() => Promise<unknown>> = [];
  add(step: () => Promise<unknown>) { this.steps.push(step); }
  async close() {
    let failed = false;
    for (const step of this.steps.splice(0).reverse()) { try { await step(); } catch { failed = true; } }
    if (failed) throw new Error('FAIL: cleanup resource testing gagal; tinjau resource run ini secara manual.');
  }
}
export async function withCleanup<T>(body: (cleanup: Cleanup) => Promise<T>): Promise<T> {
  const cleanup = new Cleanup();
  try { return await body(cleanup); } finally { await cleanup.close(); }
}
export function fixtureMigration(sql: string, schema: string) {
  const id = fixtureIdentifier(schema);
  // Inspect identifiers outside SQL strings/comments; only the reviewed source
  // schema and reviewed table-qualified constraint expressions are permitted.
  const identifiers = sql.replace(/'([^']|'')*'/g, "''").replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const match of identifiers.matchAll(/("[A-Za-z_][A-Za-z0-9_]*"|\b[A-Za-z_][A-Za-z0-9_]*)\s*\./g)) {
    if (!['"public"', '"auth_users"', '"auth_memberships"', '"academic_years"', '"academic_semesters"', '"academic_placements"', '"bank_questions"', '"question_banks"', '"question_images"', '"exams"', '"exam_attempts"', '"exam_responses"', '"exam_results"', '"exam_question_grades"'].includes(match[1]!)) throw new Error('Unreviewed migration qualification');
  }
  const result = sql.replaceAll('"public".', `${id}.`);
  if (/\bpublic\s*\./i.test(result)) throw new Error('Unsafe migration qualification');
  return result;
}

export class AcquisitionFailure extends Error {
  constructor(readonly initializationErrors: unknown[], readonly cleanupErrors: unknown[]) {
    super(`FAIL: inisialisasi paralel gagal (${initializationErrors.length}); cleanup gagal (${cleanupErrors.length}). Detail sensitif disembunyikan.`);
  }
}
export async function acquireFixtures<T extends { close(): Promise<void> }>(factories: Array<() => Promise<T>>): Promise<T[]> {
  const acquired: T[] = [];
  const results = await Promise.allSettled(factories.map(async factory => {
    const resource = await factory(); acquired.push(resource); return resource;
  }));
  const errors = results.filter(r => r.status === 'rejected').map(r => r.reason);
  if (errors.length) {
    const cleanup = await Promise.allSettled(acquired.map(resource => resource.close()));
    throw new AcquisitionFailure(errors, cleanup.filter(r => r.status === 'rejected').map(r => r.reason));
  }
  return results.map(r => (r as PromiseFulfilledResult<T>).value);
}

export async function closeFixtures(resources: Array<{ close(): Promise<void> }>) {
  const results = await Promise.allSettled(resources.map(resource => resource.close()));
  const errors = results.filter(r => r.status === 'rejected').map(r => r.reason);
  if (errors.length) throw new AcquisitionFailure([], errors);
}
