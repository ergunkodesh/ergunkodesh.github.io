// Renders the share picture and the tab and home-screen icons.
//
//   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core node _tools/images.mjs
//
// Apps keep a shared picture for a long time. When share.html changes, give the
// file a new name here and in the og:image tag of index.html.
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { root, serve } from '../_checks/serve.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const site = await serve();
const browser = await chromium.launch();

const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(site.base + '/_tools/share.html');
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(root, 'assets/share-2026-12.png') });

const mark = await readFile(join(root, 'favicon.svg'), 'utf8');
async function icon(size, svg = mark) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`);
  return page.screenshot({ omitBackground: true });
}

// iOS rounds the corners itself, so its icon is a full square.
await writeFile(join(root, 'apple-touch-icon.png'), await icon(180, mark.replace(' rx="8"', '')));

// An .ico file is a small header in front of a PNG.
const png = await icon(32);
const header = Buffer.alloc(22);
header.writeUInt16LE(1, 2); // icon
header.writeUInt16LE(1, 4); // one image
header.set([32, 32], 6);
header.writeUInt16LE(1, 10);
header.writeUInt16LE(32, 12);
header.writeUInt32LE(png.length, 14);
header.writeUInt32LE(header.length, 18);
await writeFile(join(root, 'favicon.ico'), Buffer.concat([header, png]));

await browser.close();
site.close();
