// P9: gretl's GUI shows a plot. In headless Chrome: open a script through the page ("Open from computer"),
// run it (Ctrl+R in the script editor); its `gnuplot` command makes gretl run gnuplot (patch 0012 ->
// runtime/gw-spawn.c -> a gnuplot worker), which writes ~/.gretl/gretltmp.png; gretl then shows it in a plot
// window. Checks: the output and plot windows appear, no gnuplot error, gretl is still running.
// P8b: gnuplot's module is downloaded for the plot, not at start-up.
// Screenshot: $GW/t/gui-plot.png. Exit code 0 = pass.
import fs from 'fs';
const GW = process.env.GW;
const { boot, sleep } = await import(GW + '/port/tests/driver.mjs');
const T = GW + '/t', LOG = T + '/gui-plot.log';
process.env.GW_LOG = LOG; fs.writeFileSync(LOG, '');
const fail = async (b, msg) => { console.log('FAIL ' + msg); console.log(b.logs.filter(l => /rror|CRITICAL|!!|W!|abort|exit|gnuplot|spawn/i.test(l)).slice(0, 40).join('\n')); await b.page.screenshot({ path: T + '/gui-plot.png' }); await b.close(); process.exit(1); };
const ready = async (b) => { for (let t = 0; t < 240; t++) { if (await b.page.evaluate(() => !!window.gretlReady)) return; await sleep(500); } await fail(b, 'gretl not ready'); };
const wins = (b) => b.page.evaluate(() => k.display.wins.filter(w => w.visible && w.w >= 200 && w.h >= 150).map(w => ({ x: w.x, y: w.y, w: w.w, h: w.h })));

const dir = fs.mkdtempSync(T + '/plot-'), INP = dir + '/gw-plot.inp';
fs.writeFileSync(INP, 'nulldata 20\nseries x = index\nseries y = x^2 / 10\n# a script runs in batch mode: without --output=display gretl only writes a .plt file\ngnuplot y x --output=display\n');

const b = await boot(GW + '/gui-out', 'index.html', { w: 1024, h: 768, log: false });
await ready(b);
await (await b.page.$('#pick')).uploadFile(INP);
let w0 = await wins(b), w1 = w0;
for (let t = 0; t < 60 && w1.length <= w0.length; t++) { await sleep(500); w1 = await wins(b); }
if (w1.length <= w0.length) await fail(b, 'the script editor did not open');
const ed = w1[w1.length - 1];
await b.page.mouse.click(ed.x + ed.w / 2, ed.y + Math.min(ed.h - 20, 150)); await sleep(300);
const gpLoads = () => b.page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /gnuplot\.wasm/.test(e.name)).length);
if (await gpLoads()) await fail(b, 'gnuplot was loaded before the first plot');
await b.page.keyboard.down('Control'); await b.page.keyboard.press('r'); await b.page.keyboard.up('Control');

// gretl loads ~/.gretl/gretltmp.png into the plot window and then deletes it, so the check is the window:
// after Ctrl+R two large windows must appear, the script output and the plot (an error box is smaller).
const big = (ws) => ws.filter(w => w.w >= 500 && w.h >= 400).length;
let w2 = await wins(b);
for (let t = 0; t < 120 && big(w2) < big(w1) + 2; t++) { await sleep(500); w2 = await wins(b); }
await sleep(1500);
await b.page.screenshot({ path: T + '/gui-plot.png' });
if (big(w2) < big(w1) + 2) await fail(b, `no plot window (large windows ${big(w1)} -> ${big(w2)})`);
if (b.logs.some(l => /not available in the browser|gnuplot.*(error|failed)/i.test(l))) await fail(b, 'gnuplot error in the log');
if (await gpLoads() !== 1) await fail(b, 'gnuplot.wasm was not fetched exactly once');
console.log(`windows: ${w0.length} -> ${w1.length} (editor) -> ${w2.length} (plot)`);
if (!(await b.page.evaluate(() => !!window.gretlReady))) await fail(b, 'gretl exited');
const errs = b.logs.filter(l => /^!!|^W!/.test(l));
await b.close();
if (errs.length) { console.log(errs.slice(0, 20).join('\n')); console.log('FAIL page/worker errors'); process.exit(1); }
console.log('PASS gretl shows a gnuplot plot');
