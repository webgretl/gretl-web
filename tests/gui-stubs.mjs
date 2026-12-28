// P10: what the browser can't do fails cleanly, and links open in the browser. In headless Chrome:
//  1. A script with a foreign (R) block, run with Ctrl+R (patch 0013): gretl shows its output window
//     with the error and keeps running; nothing tries to fork.
//  2. The page (web/gui/page.js) handles a request file as runtime/gw-app.c gw_open() writes it.
//  3. Help > User's guide: the manual isn't installed, so gretl (patch 0015) opens the online copy through
//     gretl_fork() -> gw_open() -> the page, which records it in window.gwOpened. Real clicks on the menu (P13:
//     the windows covering gretl's main window are closed first; the probe runtime/gw-test.c gives positions).
//     P14b: the real clicks must work; if they fail where gretl placed its window, they are tried again with the
//     window moved to the left edge (the Help popup near the right edge of the display, docs/gaps.md).
// Screenshot: $GW/t/gui-stubs.png. Exit code 0 = pass.
import fs from 'fs';
import { start, sleep, T } from './gui-probe.mjs';
const fail = async (b, msg) => { console.log('FAIL ' + msg); console.log(b.logs.filter(l => /rror|CRITICAL|!!|W!|abort|exit|fork|spawn|gw-req/i.test(l)).slice(0, 40).join('\n')); await b.page.screenshot({ path: T + '/gui-stubs.png' }); await b.close(); process.exit(1); };
const ready = async (b) => { for (let t = 0; t < 240; t++) { if (await b.page.evaluate(() => !!window.gretlReady)) return; await sleep(500); } await fail(b, 'gretl not ready'); };
const wins = (b) => b.page.evaluate(() => k.display.wins.filter(w => w.visible && w.w >= 200 && w.h >= 150).map(w => ({ x: w.x, y: w.y, w: w.w, h: w.h })));

const dir = fs.mkdtempSync(T + '/stubs-'), INP = dir + '/gw-foreign.inp';
fs.writeFileSync(INP, 'nulldata 5\nforeign language=R\n  print(1)\nend foreign\n');

const b = await start('gui-stubs', { w: 1024, h: 768 });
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

// 3. Help > User's guide, with real clicks. (In P10 the click landed on the script editor covering the main window.)
await b.probe('close'); await sleep(1000);
const help = (await b.menus()).filter(i => /^main\|Help\|/.test(i.path));
const guide = help.find(i => i.kind === 'S' && /guide/i.test(i.path) && !/\|.*\|.*\|/.test(i.path));
console.log('Help menu: ' + help.map(i => i.path.slice(10)).join(', '));
for (const m of ['main|Help', 'main|File']) console.log(`menuinfo ${m}:\n` + await b.probe('menuinfo ' + m)); // P14b diagnosis
if (!guide) await fail(b, "no Help > User's guide item");
// P14b: the Help popup isn't drawn when the main window sits near the right edge of the display (docs/gaps.md);
// first where gretl put the window, then (if that fails) with the window moved to the left edge
let opened = [], where = 'as placed';
for (const pos of [null, [0, 40]]) {
  if (pos) { await b.page.keyboard.press('Escape'); await sleep(300); console.log('probe: ' + await b.probe('move ' + pos.join(' '))); await sleep(1000); where = 'window moved to the left edge'; }
  const err = await b.clickMenu(guide.path);
  if (!err) for (let t = 0; t < 40 && !opened.length; t++) { await sleep(250); opened = await b.page.evaluate(() => window.gwOpened); }
  console.log(`real clicks (${where}): ${err || 'clicked'}; opened: ${JSON.stringify(opened)}; browser tabs opened: ${await b.closeTabs()}; clicks: ${b.trace.join('; ')}`);
  if (!pos) await b.shot('gui-stubs-menu-click-1');
  if (opened.length) break;
}
const clicked = opened.length > 0;
if (!clicked) { // P14b diagnosis: open the top menus with real clicks; how did GTK size each popup?
  for (const m of ['File', 'Tools', 'Data', 'View', 'Help']) {
    await b.page.keyboard.press('Escape'); await sleep(400);
    const g = await b.geom('main|' + m); if (!g) { console.log(`popup ${m}: menu-bar item not shown`); continue; }
    await b.page.mouse.click(g.x + Math.min(30, g.w / 2), g.y + g.h / 2); await sleep(800);
    const first = (await b.menus()).find((i) => i.path.startsWith(`main|${m}|`) && i.path.split('|').length === 3);
    console.log(`popup ${m}: ${await b.probe('popupinfo main|' + m)}; first item ${first && first.path.slice(5)}: ${first ? await b.probe('geom ' + first.path) : '-'}`);
  }
  await b.page.keyboard.press('Escape');
}
if (!opened.length) { // the click or the handler? the same item activated through the probe
  await b.shot('gui-stubs-menu-click');
  console.log('probe: ' + await b.probe('activate ' + guide.path));
  for (let t = 0; t < 40 && !opened.length; t++) { await sleep(250); opened = await b.page.evaluate(() => window.gwOpened); }
  console.log('opened via the probe: ' + JSON.stringify(opened) + '; windows: ' + JSON.stringify(await b.wins()));
}
await b.shot('gui-stubs-menu');
if (!opened.some(s => /^url https:\/\/\S+gretl-guide\S*\.pdf$/.test(s))) await fail(b, `Help > ${guide.path.slice(10)} did not open the online manual`);
if (!clicked) await fail(b, `Help > ${guide.path.slice(10)} works through the probe but not with real clicks (geom? clicks: ${b.trace.join('; ')})`);
console.log(`OK Help > User's guide opens the online manual (real clicks, ${where})`);

if (!(await b.page.evaluate(() => !!window.gretlReady))) await fail(b, 'gretl exited');
const errs = b.logs.filter(l => /^!!|^W!/.test(l));
await b.close();
if (errs.length) { console.log(errs.slice(0, 20).join('\n')); console.log('FAIL page/worker errors'); process.exit(1); }
console.log('PASS a foreign block fails cleanly; the page opens what gretl asks it to');
