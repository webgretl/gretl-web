// E8: drives the web console (web/console) in headless Chrome: load, run a script, a console command
// that uses state from the script, upload a CSV, store a file. Writes a screenshot.
// Usage: node web-browser.mjs <url of index.html> <chrome binary> <screenshot.png> <scratch dir>
import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [url, chrome, shot, scratch] = process.argv.slice(2);
let failed = 0;
const check = (name, ok, detail) => {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || !detail ? '' : '\n' + String(detail).slice(-3000)));
  if (!ok) failed++;
};

const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 800 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

const state = (s, timeout = 120000) => page.waitForFunction((s) => document.body.dataset.state === s, { timeout }, s);
const output = () => page.$eval('#output', (e) => e.textContent);
const files = () => page.$$eval('#files a', (as) => as.map((a) => a.textContent));
const runScript = async (code) => {
  await page.$eval('#editor', (e, c) => { e.value = c; }, code);
  await page.click('#run');
  await state('done');
};

try {
  const t = Date.now();
  await page.goto(url);
  await state('ready');
  check(`page loads gretl (${((Date.now() - t) / 1000).toFixed(1)} s)`, true);

  await runScript('open data4-1\nols price 0 sqft\n');
  let out = await output();
  check('script runs: OLS on data4-1', /52\.3509/.test(out) && /0\.138750/.test(out), out);

  await page.type('#cmdline', 'scalar r2 = $rsq');
  await page.keyboard.press('Enter');
  await state('done');
  await page.type('#cmdline', 'print r2');
  await page.keyboard.press('Enter');
  await state('done');
  out = await output();
  check('console commands keep session state', /0\.82052(2\b|187)/.test(out), out);

  const csv = join(scratch, 'upload.csv');
  writeFileSync(csv, 'x,y\n1,2\n2,4.1\n3,5.9\n4,8.2\n5,9.8\n');
  const input = await page.$('#upload');
  await input.uploadFile(csv);
  await page.waitForFunction(() => [...document.querySelectorAll('#files a')].some((a) => a.textContent === 'upload.csv'),
    { timeout: 10000 });
  check('upload appears in the file list', true);

  await runScript('open upload.csv\nols y 0 x\nstore saved.csv\n');
  out = await output();
  check('uploaded data is used', /1\.9/.test(out) && (await page.$eval('body', (b) => b.dataset.rc)) === '0', out);
  check('stored file is listed for download', (await files()).includes('saved.csv'), (await files()).join(' '));
} catch (e) {
  check('browser test ran to the end', false, e.stack + '\n--- output:\n' + (await output().catch(() => '')));
}
check('no page errors', errors.length === 0, errors.join('\n'));
await page.screenshot({ path: shot });
await browser.close();
console.log(failed ? `${failed} FAILED` : 'all browser checks passed');
process.exit(failed ? 1 : 0);
