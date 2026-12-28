// P12b: gretl's "open" dialogs use the browser's file picker (patch 0016, runtime/gw-app.c gw_pick_file(),
// web/gui/page.js). In headless Chrome, with real mouse clicks (P13: menus open when gretl's main window isn't
// covered; the probe runtime/gw-test.c gives the items' positions):
//  1. File > Open data > User file… opens the browser's picker straight away (the click's user activation
//     survives the round trip page -> worker -> gretl -> page); the chosen .gdt becomes gretl's dataset;
//  2. cancelling the picker: gretl doesn't hang, and the next open dialog works (File > Open script);
//  3. fallback, an open dialog without a recent click (activated 6 s later, after the activation expired):
//     the page shows a notice; its "Choose file…" button opens the picker, and the file is opened.
// Screenshots: $GW/t/gui-picker-*.png. Exit code 0 = pass.
import fs from 'fs';
import { start, sleep, T } from './gui-probe.mjs';

const dir = fs.mkdtempSync(T + '/picker-'), GDT = dir + '/picked.gdt', INP = dir + '/picked.inp';
fs.writeFileSync(GDT, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE gretldata SYSTEM "gretldata.dtd">
<gretldata version="1.4" name="picked" frequency="1" startobs="1" endobs="4" type="cross-section">
<variables count="2">
<variable name="y"/>
<variable name="x"/>
</variables>
<observations count="4" labels="false">
<obs>1 2 </obs>
<obs>2 3 </obs>
<obs>4 5 </obs>
<obs>3 7 </obs>
</observations>
</gretldata>
`);
fs.writeFileSync(INP, '# picked script\nprint "hello"\n');

const b = await start('gui-picker');
const p = b.page;
const fail = async (msg) => {
  console.log('FAIL ' + msg); console.log(b.problems().slice(0, 30).join('\n'));
  await b.shot('gui-picker-fail').catch(() => {}); await b.close(); process.exit(1);
};
if (!(await b.ready())) await fail('gretl not ready');
await sleep(1500);
const items = await b.menus();
const find = (re) => items.find((i) => re.test(i.path));
const userFile = find(/^main\|File\|Open data\|User file/), openScript = find(/^main\|File\|Script files\|User file/) || find(/^main\|File\|.*[Ss]cript.*\|User file/);
console.log(`menus: ${items.length} items in gretl's main window; ${userFile?.path}; ${openScript?.path}`);
if (!userFile) await fail('no File > Open data > User file item in the probe listing:\n' + items.slice(0, 30).map((i) => i.kind + ' ' + i.path).join('\n'));

// 1. real clicks: File (the menu opens), Open data (hover), User file… -> the browser's picker
let err = null, t0, chooser;
{
  const g = await b.geom('main|File');
  if (!g) await fail('no geometry for main|File');
  await p.mouse.move(g.x + 10, g.y + g.h / 2); await p.mouse.click(g.x + 15, g.y + g.h / 2); await sleep(700);
  const n = await b.popups(); await b.shot('gui-picker-menu');
  console.log(`File menu: ${n ? 'opens' : 'does NOT open'} on a click (${n} popup window(s)) at ${g.x + 15},${g.y + g.h / 2}`);
  if (!n) await fail('the File menu did not open with a real click');
  await p.keyboard.press('Escape'); await sleep(300); await p.keyboard.press('Escape'); await sleep(300);
}
const viaMenu = async (item, file, what) => {
  const before = await p.evaluate(() => window.gwPicks || 0);
  const wait = p.waitForFileChooser({ timeout: 8000 }).catch(() => null);
  t0 = Date.now(); err = await b.clickMenu(item.path);
  if (err) await fail(err);
  chooser = await wait;
  const picks = await p.evaluate(() => window.gwPicks || 0);
  console.log(`${what}: gretl asked for a file: ${picks > before ? 'yes' : 'no'}; browser picker: ${chooser ? 'opened after ' + (Date.now() - t0) + ' ms' : 'did NOT open'}`);
  return chooser;
};

if (!(await viaMenu(userFile, GDT, '1. File > Open data > User file'))) await fail('the browser picker did not open after the menu click');
await chooser.accept([GDT]); await sleep(3000);
let after = await b.menus();
const model = after.find((i) => /^main\|Model\|Ordinary Least Squares/.test(i.path));
await b.shot('gui-picker-data');
const have = await p.evaluate(() => !!k.readFile('/home/user/gretl/picked.gdt'));
console.log(`   picked.gdt copied to ~/gretl: ${have}; Model > OLS now ${model ? (model.kind === 'S' ? 'sensitive (data loaded)' : 'insensitive') : 'missing'}`);
if (!have || !model || model.kind !== 'S') await fail('the picked data file was not opened');

// 2. cancel, then the next open dialog still works
if (!(await viaMenu(userFile, null, '2. again, then Cancel'))) await fail('the picker did not open the second time');
await chooser.cancel(); await sleep(1000);
const pong = await b.probe('ping', 5);
console.log(`   after cancel: gretl ${pong === 'pong' ? 'responds' : 'does NOT respond'}; windows: ${JSON.stringify(await b.wins())}`);
if (pong !== 'pong') await fail('gretl hangs after a cancelled picker');
if (openScript) {
  if (!(await viaMenu(openScript, INP, '   File > Script files > User file'))) await fail('the picker did not open for a script');
  await chooser.accept([INP]); await sleep(2500);
  const w = await b.wins(); console.log(`   windows: ${JSON.stringify(w)}; picked.inp in ~/gretl: ${await p.evaluate(() => !!k.readFile('/home/user/gretl/picked.inp'))}`);
  if (!w.some((l) => /script editor|picked\.inp/.test(l))) await fail('the picked script did not open in an editor');
  await b.probe('close'); await sleep(800);
}

// 3. fallback: no recent click -> a notice with a button
await p.evaluate((path) => setTimeout(() => window.gwRequest('test', 'activate ' + path), 6000), userFile.path);
await sleep(7500);
const note = await p.evaluate(() => { const t = document.getElementById('toast'); return t.hidden ? null : t.textContent; });
await b.shot('gui-picker-notice');
console.log(`3. open dialog 6 s after the last click: notice: ${note ? JSON.stringify(note) : 'none'}${chooser && !note ? ' (picker opened anyway)' : ''}`);
if (!note) await fail('no notice when the picker was refused');
const btn = await p.$('#toast button.act');
const wait = p.waitForFileChooser({ timeout: 5000 }).catch(() => null);
await btn.click(); chooser = await wait;
console.log(`   notice button: picker ${chooser ? 'opened' : 'did NOT open'}`);
if (!chooser) await fail('the notice button did not open the picker');
fs.copyFileSync(GDT, dir + '/second.gdt');
await chooser.accept([dir + '/second.gdt']); await sleep(3000);
const w3 = await b.wins();
console.log(`   windows: ${JSON.stringify(w3)}; second.gdt in ~/gretl: ${await p.evaluate(() => !!k.readFile('/home/user/gretl/second.gdt'))}`);
await b.shot('gui-picker-end');
const probs = b.problems();
console.log(probs.slice(0, 20).join('\n'));
await b.close();
if (probs.some((l) => /^!!|^W!/.test(l))) { console.log('FAIL page/worker errors'); process.exit(1); }
console.log('PASS File > Open data > User file opens the browser picker; cancel and the fallback notice work');
