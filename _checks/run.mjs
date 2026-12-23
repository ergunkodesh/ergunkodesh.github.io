// Browser checks for the hand-written pages. Nothing leaves this machine: any
// request to another host is refused unless a check answers it.
//
//   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core node _checks/run.mjs
//
// The folder name starts with an underscore so GitHub Pages does not publish it.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import notFound from './404.check.mjs';
import home from './home.check.mjs';
import prayer from './prayer.check.mjs';
import speaker from './speaker.check.mjs';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
const playwright = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');

const checks = [notFound, home, speaker, prayer].flatMap(Object.entries);

const only = process.argv[2];
const site = await serve();
let failed = 0;
for (const engine of ['chromium', 'webkit']) {
  const browser = await playwright[engine].launch();
  for (const [name, run] of checks) {
    if (only && !name.includes(only)) continue;
    const open = async (options = {}) => {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 }, timezoneId: 'America/Chicago', ...options,
      });
      await context.route((url) => url.origin !== site.base, (route) => route.abort());
      return context.newPage();
    };
    try {
      await run({ open, base: site.base, requests: site.requests, engine, assert });
      console.log(`ok    ${engine}  ${name}`);
    } catch (error) {
      failed += 1;
      console.log(`FAIL  ${engine}  ${name}\n      ${String(error.message).split('\n').slice(0, 6).join('\n      ')}`);
    }
  }
  await browser.close();
}
site.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
