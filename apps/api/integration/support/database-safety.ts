import { isIP } from 'node:net';
import { z } from 'zod';
import type { PoolClient } from 'pg';

export class TestBlocked extends Error { constructor(message: string) { super(`BLOCKED: ${message}`); } }
const blocked = () => new TestBlocked('Database testing gagal verifikasi keselamatan. Tidak ada DDL diizinkan.');
const targetSchema = z.strictObject({
  host: z.string().min(1), port: z.number().int().min(1).max(65535), database: z.string().regex(/^[a-z][a-z0-9_]*$/),
  role: z.string().regex(/^[a-z][a-z0-9_]*$/), serverAddress: z.string().refine(v => isIP(v) !== 0),
  serverPort: z.number().int().min(1).max(65535),
});
export type TestTarget = z.infer<typeof targetSchema>;
const host = (v: string) => v.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
export function parseConnection(raw: string | undefined) {
  try {
    if (!raw?.trim()) throw blocked();
    const url = new URL(raw);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.username || url.hash || url.search) throw blocked();
    const database = decodeURIComponent(url.pathname.slice(1));
    if (!/^[a-z][a-z0-9_]*$/.test(database)) throw blocked();
    return { url, database, host: host(url.hostname), port: Number(url.port || 5432), role: decodeURIComponent(url.username) };
  } catch { throw blocked(); }
}
export function readTestConfig(values: NodeJS.ProcessEnv = process.env) {
  const test = parseConnection(values.TEST_DATABASE_URL);
  // Require the operational database NAME for a conservative deny rule; never connect to it.
  const application = parseConnection(values.DATABASE_URL);
  let targets: TestTarget[];
  try { targets = z.array(targetSchema).min(1).parse(JSON.parse(values.TEST_DATABASE_ALLOWED_TARGETS || '')); } catch { throw blocked(); }
  if (['postgres', 'template0', 'template1', 'kanzus_cbt'].includes(test.database) || test.database === application.database || test.role === application.role) throw blocked();
  const target = targets.find(t => host(t.host) === test.host && t.port === test.port && t.database === test.database && t.role === test.role);
  if (!target || targets.filter(t => host(t.host) === test.host && t.port === test.port && t.database === test.database && t.role === test.role).length !== 1) throw blocked();
  return { connectionString: test.url.href, target, applicationDatabase: application.database, applicationRole: application.role };
}
export interface DatabaseIdentity {
  database: string; role: string; address: string; port: number; session_role: string;
  dangerous: boolean; can_create: boolean; public_create: boolean; other_access: boolean;
}
export function verifyIdentity(identity: DatabaseIdentity, target: TestTarget) {
  if (identity.database !== target.database || identity.role !== target.role || identity.session_role !== target.role ||
      host(identity.address || '') !== host(target.serverAddress) || identity.port !== target.serverPort ||
      identity.dangerous !== false || identity.can_create !== true || identity.public_create !== false || identity.other_access !== false) throw blocked();
}
export async function verifyDatabase(client: Pick<PoolClient, 'query'>, config: ReturnType<typeof readTestConfig>) {
  try {
    await client.query('BEGIN READ ONLY');
    const result = await client.query<DatabaseIdentity>(`SELECT current_database() AS database, current_user AS role,
      session_user AS session_role, host(inet_server_addr()) AS address, inet_server_port() AS port,
      EXISTS (SELECT 1 FROM pg_roles r WHERE pg_has_role(current_user,r.oid,'MEMBER') AND
        (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication OR r.rolbypassrls OR r.rolname LIKE 'pg_%')) AS dangerous,
      has_database_privilege(current_user,current_database(),'CREATE') AS can_create,
      has_schema_privilege(current_user,'public','CREATE') AS public_create,
      EXISTS (SELECT 1 FROM pg_database d WHERE NOT d.datistemplate AND d.datname <> current_database()
        AND (has_database_privilege(current_user,d.oid,'CONNECT') OR pg_has_role(current_user,d.datdba,'MEMBER'))) AS other_access`);
    if (result.rows.length !== 1) throw blocked();
    verifyIdentity(result.rows[0]!, config.target);
    await client.query('ROLLBACK');
  } catch { await client.query('ROLLBACK').catch(() => {}); throw blocked(); }
}
