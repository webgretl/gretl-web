// G3: opens gretl's GUI page (scripts/gui-link.sh output, $GW/gui-out) in headless Chrome with the port's
// tests/driver.mjs, waits for gretl's main window, saves a screenshot. Exit code 0 = pass.
import fs from 'fs';
const GW = process.env.GW;
const { boot, sleep } = await import(GW + '/port/tests/driver.mjs');
const LOG = GW + '/t/gui-window.log', SHOT = GW + '/t/gui-window.png';
process.env.GW_LOG = LOG; fs.writeFileSync(LOG, '');
const b = await boot(GW + '/gui-out', 'index.html', { w: 1024, h: 768, log: false });
const wins = () => b.page.evaluate(() => window.k && k.display.wins.filter(w => w.visible)
  .map(w => ({ title: w.title, x: w.x, y: w.y, w: w.w, h: w.h })) || []);
const show = () => b.logs.filter(l => /rror|CRITICAL|WARNING|!!|W!|gretl|abort|exit/i.test(l)).slice(0, 30).join('\n');
let win, last;
// gretl's main window: the largest visible window, at least 300x200 (titles don't reach the display).
for (let t = 0; t < 180 && !win; t++) {
  await sleep(500); last = await wins();
  win = last.filter(w => w.w >= 300 && w.h >= 200).sort((a, c) => c.w * c.h - a.w * a.h)[0];
}
await sleep(win ? 2000 : 0);
await b.page.screenshot({ path: SHOT });
if (!win) { console.log('FAIL no window of at least 300x200 after 90 s; windows: ' + JSON.stringify(last) + '\n' + show()); await b.close(); process.exit(1); }
console.log('windows: ' + JSON.stringify(await wins()));
const errs = b.logs.filter(l => /^!!|^W!/.test(l));
console.log(show());
await b.close();
if (errs.length) { console.log('FAIL page/worker errors'); process.exit(1); }
console.log('PASS gretl main window shown (' + win.w + 'x' + win.h + ')');
