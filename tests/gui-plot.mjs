// P9: gretl's GUI shows a plot. In headless Chrome: open a script through the page ("Open from computer"),
// run it (Ctrl+R in the script editor); its `gnuplot` command makes gretl run gnuplot (patch 0012 ->
// runtime/gw-spawn.c -> a gnuplot worker), which writes ~/.gretl/gretltmp.png; gretl then shows it in a plot
// window. Checks: the PNG exists and is a PNG, a new window appears, gretl is still running.
// Screenshot: $GW/t/gui-plot.png, gnuplot's PNG: $GW/t/gui-plot-gretltmp.png. Exit code 0 = pass.
import fs from 'fs';
const GW = process.env.GW;
const { boot, sleep } = await import(GW + '/port/tests/driver.mjs');
const T = GW + '/t', LOG = T + '/gui-plot.log';
process.env.GW_LOG = LOG; fs.writeFileSync(LOG, '');
const fail = async (b, msg) => { console.log('FAIL ' + msg); console.log(b.logs.filter(l => /rror|CRITICAL|!!|W!|abort|exit|gnuplot|spawn/i.test(l)).slice(0, 40).join('\n')); await b.page.screenshot({ path: T + '/gui-plot.png' }); await b.close(); process.exit(1); };
const ready = async (b) => { for (let t = 0; t < 240; t++) { if (await b.page.evaluate(() => !!window.gretlReady)) return; await sleep(500); } await fail(b, 'gretl not ready'); };
const wins = (b) => b.page.evaluate(() => k.display.wins.filter(w => w.visible && w.w >= 200 && w.h >= 150).map(w => ({ x: w.x, y: w.y, w: w.w, h: w.h })));
const PNG = '/home/user/.gretl/gretltmp.png';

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
await b.page.keyboard.down('Control'); await b.page.keyboard.press('r'); await b.page.keyboard.up('Control');

let png = null;
for (let t = 0; t < 120 && !png; t++) { await sleep(500); png = await b.page.evaluate((p) => { const d = k.readFile(p); return d && d.length ? Array.from(d) : null; }, PNG); }
if (!png) await fail(b, 'gnuplot wrote no ' + PNG);
const buf = Buffer.from(png); fs.writeFileSync(T + '/gui-plot-gretltmp.png', buf);
if (buf.readUInt32BE(0) !== 0x89504e47) await fail(b, PNG + ' is not a PNG');
console.log(`gnuplot: ${PNG} ${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}, ${buf.length} bytes`);

let w2 = await wins(b);
for (let t = 0; t < 40 && w2.length <= w1.length; t++) { await sleep(500); w2 = await wins(b); }
await sleep(1500);
await b.page.screenshot({ path: T + '/gui-plot.png' });
if (w2.length <= w1.length) await fail(b, `no plot window (windows ${w1.length} -> ${w2.length})`);
console.log(`windows: ${w0.length} -> ${w1.length} (editor) -> ${w2.length} (plot)`);
if (!(await b.page.evaluate(() => !!window.gretlReady))) await fail(b, 'gretl exited');
const errs = b.logs.filter(l => /^!!|^W!/.test(l));
await b.close();
if (errs.length) { console.log(errs.slice(0, 20).join('\n')); console.log('FAIL page/worker errors'); process.exit(1); }
console.log('PASS gretl shows a gnuplot plot');
