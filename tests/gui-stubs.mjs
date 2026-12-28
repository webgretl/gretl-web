// P10: what the browser can't do fails cleanly, and links open in the browser. In headless Chrome:
//  1. A script with a foreign (R) block, run with Ctrl+R (patch 0013): gretl shows its output window
//     with the error and keeps running; nothing tries to fork.
//  2. The page (web/gui/page.js) handles a request file as runtime/gw-app.c gw_open() writes it.
//  3. Help > User's guide: the manual isn't installed, so gretl (patch 0015) opens the online copy through
//     gretl_fork() -> gw_open() -> the page, which records it in window.gwOpened. Reported, not yet required.
// Screenshot: $GW/t/gui-stubs.png. Exit code 0 = pass.
import fs from 'fs';
const GW = process.env.GW;
const { boot, sleep } = await import(GW + '/port/tests/driver.mjs');
const T = GW + '/t', LOG = T + '/gui-stubs.log';
process.env.GW_LOG = LOG; fs.writeFileSync(LOG, '');
const fail = async (b, msg) => { console.log('FAIL ' + msg); console.log(b.logs.filter(l => /rror|CRITICAL|!!|W!|abort|exit|fork|spawn|gw-req/i.test(l)).slice(0, 40).join('\n')); await b.page.screenshot({ path: T + '/gui-stubs.png' }); await b.close(); process.exit(1); };
const ready = async (b) => { for (let t = 0; t < 240; t++) { if (await b.page.evaluate(() => !!window.gretlReady)) return; await sleep(500); } await fail(b, 'gretl not ready'); };
const wins = (b) => b.page.evaluate(() => k.display.wins.filter(w => w.visible && w.w >= 200 && w.h >= 150).map(w => ({ x: w.x, y: w.y, w: w.w, h: w.h })));

const dir = fs.mkdtempSync(T + '/stubs-'), INP = dir + '/gw-foreign.inp';
fs.writeFileSync(INP, 'nulldata 5\nforeign language=R\n  print(1)\nend foreign\n');

const b = await boot(GW + '/gui-out', 'index.html', { w: 1024, h: 768, log: false });
await ready(b);

// 1. a foreign block
await (await b.page.$('#pick')).uploadFile(INP);
let w0 = await wins(b), w1 = w0;
for (let t = 0; t < 60 && w1.length <= w0.length; t++) { await sleep(500); w1 = await wins(b); }
if (w1.length <= w0.length) await fail(b, 'the script editor did not open');
const ed = w1[w1.length - 1];
await b.page.mouse.click(ed.x + ed.w / 2, ed.y + Math.min(ed.h - 20, 150)); await sleep(300);
await b.page.keyboard.down('Control'); await b.page.keyboard.press('r'); await b.page.keyboard.up('Control');
const big = (ws) => ws.filter(w => w.w >= 500 && w.h >= 300).length;
let w2 = await wins(b);
for (let t = 0; t < 60 && big(w2) <= big(w1); t++) { await sleep(500); w2 = await wins(b); }
await sleep(1000);
await b.page.screenshot({ path: T + '/gui-stubs.png' });
if (big(w2) <= big(w1)) await fail(b, `no script output window (large windows ${big(w1)} -> ${big(w2)})`);
if (b.logs.some(l => /Failed to fork|Failed to execute child/i.test(l))) await fail(b, 'something tried to fork');
console.log(`windows: ${w0.length} -> ${w1.length} (editor) -> ${w2.length} (output)`);
// 2. the page side of gw_open(): a request file as gretl writes it opens a tab
await b.page.evaluate(() => k.writeFile('/tmp/.gw-req/test-1', new TextEncoder().encode('url\nhttps://gretl.sourceforge.net/')));
await sleep(500);
if (!(await b.page.evaluate(() => window.gwOpened.includes('url https://gretl.sourceforge.net/') && !k.readFile('/tmp/.gw-req/test-1'))))
  await fail(b, 'the page did not handle a request file');
// a manual that SourceForge only offers as a download: a notice with a Download button, no tab yet
await b.page.evaluate(() => k.writeFile('/tmp/.gw-req/test-2', new TextEncoder().encode('url\nhttps://downloads.sourceforge.net/project/gretl/manual/gretl-keys.pdf')));
await sleep(500);
const note = await b.page.evaluate(() => { const t = document.getElementById('toast'); return t.hidden ? '' : t.textContent; });
if (!/gretl-keys\.pdf can't be shown.*download/s.test(note)) await fail(b, `no download notice for a SourceForge manual: "${note}"`);
console.log('download notice: ' + note.slice(0, 80) + '...');
await b.page.evaluate(() => { window.gwOpened.length = 0; document.getElementById('toast').hidden = true; });

// 3. Help > User's guide
// (from the keyboard, Alt+H and Down only highlight "Help"; its menu opens with a click. In a 1024x768 page the
// main window's "Help" is at (+543, +84) from its corner, shadow included (runs 52225450170, 52226181685).) U picks "User's guide".
const mw = (await wins(b)).sort((p, q) => q.w * q.h - p.w * p.h)[0];
console.log('main window: ' + JSON.stringify(mw));
await b.page.mouse.click(mw.x + 543, mw.y + 84); await sleep(1500);
await b.page.screenshot({ path: T + '/gui-stubs-menu.png' });
await b.page.keyboard.press('u');
let opened = [];
for (let t = 0; t < 40 && !opened.length; t++) { await sleep(250); opened = await b.page.evaluate(() => window.gwOpened); }
console.log('opened: ' + JSON.stringify(opened));
// Not yet a failure: in headless Chrome the Help menu doesn't open (neither from the keyboard nor with a click;
// screenshot gui-stubs-menu.png). Driving menus reliably is chunk P13's job.
const viaMenu = opened.some(s => /^url https:\/\/downloads\.sourceforge\.net\/project\/gretl\/manual\/gretl-guide.*\.pdf$/.test(s));
console.log(viaMenu ? "OK Help > User's guide opens the online manual" : "NOT VERIFIED Help > User's guide (the menu did not open in headless Chrome)");

if (!(await b.page.evaluate(() => !!window.gretlReady))) await fail(b, 'gretl exited');
const errs = b.logs.filter(l => /^!!|^W!/.test(l));
await b.close();
if (errs.length) { console.log(errs.slice(0, 20).join('\n')); console.log('FAIL page/worker errors'); process.exit(1); }
console.log('PASS a foreign block fails cleanly; the page opens what gretl asks it to');
