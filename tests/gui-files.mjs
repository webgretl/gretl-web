// P12: files and persistence in gretl's GUI page (web/gui/page.js). In headless Chrome:
//  1. "Open from computer" with a gretl script: the file lands in ~/gretl and gretl opens it (a script editor
//     window appears: also covers the gtksourceview fixes);
//  2. the same with a CSV data file: gretl stays up (screenshot for a look);
//  3. "My files" lists both;
//  4. after a reload, both files are back (IndexedDB) and listed again.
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
fs.writeFileSync(INP, 'nulldata 10\nseries x = normal()\nsummary x\n');
fs.writeFileSync(CSV, 'x,y\n1,2\n2,3\n3,5\n4,4\n5,7\n');

const b = await boot(GW + '/gui-out', 'index.html', { w: 1024, h: 768, log: false });
await ready(b, 'after boot');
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
const back = await b.page.evaluate(() => ['/home/user/gretl/gw-test.inp', '/home/user/gretl/gw-test.csv'].map(p => { const d = k.readFile(p); return d ? d.length : 0; }));
if (back[0] !== fs.statSync(INP).size || back[1] !== fs.statSync(CSV).size) await fail(b, 'files not restored after reload: ' + back);
txt = await listed();
if (!/gw-test\.csv/.test(txt)) await fail(b, 'My files empty after reload');
console.log(`after reload: restored ${back.join(' + ')} bytes`);

const errs = b.logs.filter(l => /^!!|^W!/.test(l));
await b.close();
if (errs.length) { console.log(errs.slice(0, 20).join('\n')); console.log('FAIL page/worker errors'); process.exit(1); }
console.log('PASS open from computer, My files, persistence');
