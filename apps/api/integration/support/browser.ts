import { chromium } from 'playwright';
import { TestBlocked } from './database-safety.js';
export async function launchTestBrowser() {
  const channel = process.env.BROWSER_CHANNEL || 'chromium';
  if (!['chromium', 'msedge'].includes(channel)) throw new TestBlocked('BROWSER_CHANNEL harus chromium atau msedge.');
  try {
    return await chromium.launch({ headless: true,
      ...(process.env.BROWSER_EXECUTABLE_PATH ? { executablePath: process.env.BROWSER_EXECUTABLE_PATH } : channel === 'msedge' ? { channel } : {}),
    });
  } catch { throw new TestBlocked('Browser testing tidak tersedia; pasang melalui prosedur operator, bukan runner.'); }
}
