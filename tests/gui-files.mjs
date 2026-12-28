// P12: files and persistence in gretl's GUI page (web/gui/page.js). In headless Chrome:
//  0. settings gretl saves: File > Exit (Ctrl+Q) writes ~/.gretl2rc; the page's "Start again" restarts gretl;
//  1. "Open from computer" with a gretl script: the file lands in ~/gretl and gretl opens it (a script editor
//     window appears: also covers the gtksourceview fixes); running it (Ctrl+R) makes gretl save a data file
//     (store ~/gretl/gw-saved.gdt);
//  2. the same with a CSV data file: gretl stays up (screenshot for a look);
//  3. "My files" lists the files;
//  4. after a reload, the uploaded files, gretl's saved data file and ~/.gretl2rc are back (IndexedDB).
// Screenshots: $GW/t/gui-files-*.png. Exit code 0 = pass.
import fs from 'fs';
const GW = process.env.GW;
const { boot, sleep } = await import(GW + '/port/tests/driver.mjs');
const T = GW + '/t', LOG = T + '/gui-files.log';
process.env.GW_LOG = LOG; fs.writeFileSync(LOG, '');
const fail = async (b, msg) => { console.log('FAIL ' + msg); console.log(b.logs.filter(l => /rror|CRITICAL|!!|W!|abort|exit/i.test(l)).slice(0, 30).join('\n')); await b.page.screenshot({ path: T + '/gui-files-fail.png' }); await b.close(); process.exit(1); };
const ready = async (b, what) => { for (let t = 0; t < 240; t++) { if (await b.page.evaluate(() => !!window.gretlReady)) return; await sleep(500); } await fail(b, 'gretl not ready ' + what); };
const bigWins = (b) => b.page.evaluate(() => k.display.wins.filter(w => w.visible && w.w >= 300 && w.h >= 200).length);

const dir = fs.mkdtempSync(T + '/files-'), INP = dir + '/gw-test.inp', CSV = dir + '/gw-test.csv';
fs.writeFileSync(INP, 'nulldata 10\nseries x = normal()\nsummary x\nstore "/home/user/gretl/gw-saved.gdt" x\n');
const has = (b, p) => b.page.evaluate((p) => { const d = k.readFile(p); return d ? d.length : 0; }, p);
const waitFile = async (b, p, s = 30) => { for (let t = 0; t < s * 2; t++) { const n = await has(b, p); if (n) return n; await sleep(500); } return 0; };
// click into the largest window (gretl's main window, or the newest big one) so keys go there
const focusWin = async (b, newest) => { const w = await b.page.evaluate((newest) => { const l = k.display.wins.filter(w => w.visible && w.w >= 300 && w.h >= 200);
  const w = newest ? l[l.length - 1] : l.sort((a, c) => c.w * c.h - a.w * a.h)[0]; return w && { x: w.x, y: w.y, w: w.w, h: w.h }; }, newest);
  if (!w) await fail(b, 'no window to focus');
  await b.page.mouse.click(w.x + w.w / 2, w.y + Math.min(w.h - 20, 150)); await sleep(300); };
const key = async (b, k1) => { await b.page.keyboard.down('Control'); await b.page.keyboard.press(k1); await b.page.keyboard.up('Control'); };
fs.writeFileSync(CSV, 'x,y\n1,2\n2,3\n3,5\n4,4\n5,7\n');

const b = await boot(GW + '/gui-out', 'index.html', { w: 1024, h: 768, log: false });
await ready(b, 'after boot');

// 0. settings: gretl writes ~/.gretl2rc on exit
await focusWin(b, false); await key(b, 'q');
for (let t = 0; t < 40 && (await b.page.evaluate(() => !!window.gretlReady)); t++) await sleep(500);
const rc = await waitFile(b, '/home/user/.gretl2rc', 10);
await b.page.screenshot({ path: T + '/gui-files-exit.png' });
if (!rc) await fail(b, 'no ~/.gretl2rc after File > Exit (gretl ' + ((await b.page.evaluate(() => !!window.gretlReady)) ? 'still running' : 'exited') + ')');
console.log(`exit: ~/.gretl2rc written (${rc} bytes)`);
await b.page.click('#again');
await ready(b, 'after Start again');
const n0 = await bigWins(b);
const pick = await b.page.$('#pick');

// 1. a script
await pick.uploadFile(INP);
let n1 = n0;
for (let t = 0; t < 60 && n1 <= n0; t++) { await sleep(500); n1 = await bigWins(b); }
await b.page.screenshot({ path: T + '/gui-files-script.png' });
if (n1 <= n0) await fail(b, `no new window after opening gw-test.inp (${n0} -> ${n1})`);
console.log(`script: windows ${n0} -> ${n1}`);
if (!(await b.page.evaluate(() => !!k.readFile('/home/user/gretl/gw-test.inp')))) await fail(b, 'gw-test.inp not in ~/gretl');
await focusWin(b, true); await key(b, 'r');
const saved = await waitFile(b, '/home/user/gretl/gw-saved.gdt', 30);
await b.page.screenshot({ path: T + '/gui-files-run.png' });
if (!saved) await fail(b, 'gretl did not save gw-saved.gdt after running the script');
console.log(`script run: gretl saved gw-saved.gdt (${saved} bytes)`);

// 2. a data file
await pick.uploadFile(CSV);
await sleep(6000);
await b.page.screenshot({ path: T + '/gui-files-data.png' });
if (!(await b.page.evaluate(() => !!window.gretlReady))) await fail(b, 'gretl exited after opening gw-test.csv');

// 3. My files
const listed = async () => { await b.page.click('#mine'); await sleep(300); const t = await b.page.$eval('#files', e => e.textContent); await b.page.click('#mine'); return t; };
let txt = await listed();
if (!/gw-test\.inp/.test(txt) || !/gw-test\.csv/.test(txt)) await fail(b, 'My files does not list both files: ' + txt.slice(0, 200));
console.log('My files lists gw-test.inp and gw-test.csv');

// 4. persistence across a reload
await b.page.evaluate(() => window.gwFlush());
await b.page.reload();
await ready(b, 'after reload');
const back = await b.page.evaluate(() => ['/home/user/gretl/gw-test.inp', '/home/user/gretl/gw-test.csv', '/home/user/gretl/gw-saved.gdt', '/home/user/.gretl2rc'].map(p => { const d = k.readFile(p); return d ? d.length : 0; }));
if (back[0] !== fs.statSync(INP).size || back[1] !== fs.statSync(CSV).size || back[2] !== saved || !back[3]) await fail(b, 'files not restored after reload (inp, csv, gdt, rc): ' + back);
txt = await listed();
if (!/gw-test\.csv/.test(txt)) await fail(b, 'My files empty after reload');
console.log(`after reload: restored gw-test.inp ${back[0]}, gw-test.csv ${back[1]}, gw-saved.gdt ${back[2]}, .gretl2rc ${back[3]} bytes`);

const errs = b.logs.filter(l => /^!!|^W!/.test(l));
await b.close();
if (errs.length) { console.log(errs.slice(0, 20).join('\n')); console.log('FAIL page/worker errors'); process.exit(1); }
console.log('PASS open from computer, My files, persistence (uploaded files, a file gretl saved, gretl settings)');
