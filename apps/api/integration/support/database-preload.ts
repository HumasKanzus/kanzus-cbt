import { readTestConfig } from './database-safety.js';
import { installChildConnectionGuard } from './verified-pool.js';
const application = JSON.parse(process.env.TEST_APPLICATION_IDENTITY || '{}') as { database?: string; role?: string };
if (!application.database || !application.role) throw new Error('BLOCKED: identitas pembanding aplikasi tidak tersedia.');
const config = readTestConfig({ ...process.env,
  DATABASE_URL: `postgresql://${encodeURIComponent(application.role)}@localhost/${encodeURIComponent(application.database)}`,
});
installChildConnectionGuard(config);
