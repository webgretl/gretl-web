// P13: the menu test. Activates every item a user can click in gretl's main-window menus, once with no data and
// once with a quarterly sample dataset (data9-7.gdt), and reports which ones crash or hang gretl.
// P14b: phase "model" does the same for the menus of a model window (OLS on data9-7, typed into gretl's command
// entry as after Alt-x), and in phases "data" and "model" the dialog an item opens gets its OK pressed with
// the defaults (probe "ok"), so the dialogs' actions run too. Modelled on the
// GIMP port's tests/menus.mjs, but items are found and named through gretl's test probe (runtime/gw-test.c):
// the probe lists the menus with their labels and activates an item as a click would (gtk_menu_item_activate);
// tests/gui-picker.mjs shows that real clicks open the same menus. After each item: the windows that opened
// are listed, then closed (as their close button does), and gretl must answer a ping.
//   usage: node tests/gui-menus.mjs [shard count]   e.g. "0 3" = items 0, 3, 6, ... of each phase
// Result lines (stdout and $GW/t/gui-menus-<shard>.txt):
//   OK|<phase>|<path>|<windows that opened>[|OK in <window> => <windows then>]
//   CRASH / HANG|<phase>|<path>|<windows>|<last log lines>
//   WARN|<phase>|<path>|<GTK criticals or other log lines>
// Exit code: 0 if the test ran to the end (crashes are findings, listed, not a test failure), 1 if it broke.
import fs from 'fs';
import { start, sleep, T } from './gui-probe.mjs';

const shard = +(process.argv[2] ?? 0), shards = +(process.argv[3] ?? 1);
const DATA = '/gretl/share/gretl/data/ramanathan/data9-7.gdt';
const OUT = `${T}/gui-menus-${shard}.txt`; fs.writeFileSync(OUT, '');
const out = (l) => { console.log(l); fs.appendFileSync(OUT, l + '\n'); };
// File > Exit ends gretl; the rest of "leave until last" changes the state the later items need
const SKIP = /\|(Exit|Quit)$/;
const LAST = /Close data set|New data set|Clear data|Delete|Restrict|Resample|Remove|Compact|Expand|Transpose|Sort/i;

let b, modelWin = null, modelHow = '';
const MODEL_CMD = 'ols QNC const PRICE INCOME';
const boot = async (phase) => {
  if (b) await b.close().catch(() => {});
  b = await start(`gui-menus-${shard}`);
  if (!(await b.ready())) throw new Error('gretl not ready after boot');
  b.cancelPickers(); // the open dialogs show the browser's picker (P12b); cancelled at once
  await sleep(1500);
  if (phase !== 'nodata') await loadData();
  if (phase === 'model') await openModel();
};
const hasData = async () => (await b.menus()).some((i) => /^main\|Model\|Ordinary Least Squares/.test(i.path) && i.kind === 'S');
const loadData = async () => {
  await b.page.evaluate((f) => window.gwRequest('open', f), DATA);
  for (let t = 0; t < 20; t++) { await sleep(500); if (await hasData()) return; }
  throw new Error('could not open ' + DATA);
};
const findModel = async () => (await b.wins()).map((w) => w.replace(/^\w+\|/, '')).find((t) => /^gretl: model \d+$/.test(t)) || null;
const waitWin = async (re, s = 10) => { for (let t = 0; t < s * 4; t++) { if ((await b.wins()).some((w) => re.test(w))) return true; await sleep(250); } return false; };
// a model window through gretl's command entry (Alt-x): the command typed with the keyboard; if the typing
// doesn't arrive, put into the entry by the probe
const openModel = async () => {
  await b.closeTabs();
  for (const how of ['typed', 'probe entry']) {
    await b.probe('close'); await sleep(500);
    await b.probe('minibuf');
    if (!(await waitWin(/\|gretl: command entry$/))) throw new Error('command entry did not open');
    await sleep(500);
    if (how === 'typed') await b.page.keyboard.type(MODEL_CMD, { delay: 30 });
    else await b.probe('entry ' + MODEL_CMD);
    await sleep(300);
    await b.probe('ok');
    if (await waitWin(/\|gretl: model \d+$/)) { modelWin = await findModel(); modelHow = how; console.log(`model window "${modelWin}" (command ${how})`); return; }
  }
  throw new Error('no model window: ' + JSON.stringify(await b.wins()));
};
const keep = () => (modelWin ? ' ' + modelWin : '');
const others = async () => (await b.wins()).filter((w) => !w.startsWith('main|') && w.replace(/^\w+\|/, '') !== modelWin);
const clean = async (phase) => { // close what the item opened; a pending browser file picker counts as cancelled
  await b.closeTabs();
  await b.page.evaluate(() => { window.gwRequest('pickcancel', ''); document.getElementById('toast').hidden = true; });
  for (let i = 0; i < 4; i++) {
    if (!(await others()).length) break;
    if (phase !== 'model') { await b.page.keyboard.press('Escape'); await sleep(200); } // Escape could reach the model window
    await b.probe('close' + keep(), 5); await sleep(500);
  }
};
const listWins = (wins) => wins.map((w) => w.replace(/^\w+\|/, '')).filter((t) => t !== modelWin && t !== 'main');

const counts = { OK: 0, WARN: 0, CRASH: 0, HANG: 0, gone: 0, oks: 0 };
for (const phase of ['nodata', 'data', 'model']) {
  modelWin = null;
  await boot(phase);
  const win = phase === 'model' ? modelWin : 'main';
  // in the model window, File > Close would close what this phase tests
  const skip = phase === 'model' ? /\|(Exit|Quit|Close)$/ : SKIP;
  let items = (await b.menus()).filter((i) => i.kind === 'S' && i.path.startsWith(win + '|') && !skip.test(i.path))
    .map((i) => i.path.slice(win.length + 1));
  items = [...items.filter((i) => !LAST.test(i)), ...items.filter((i) => LAST.test(i))];
  const mine = items.filter((_, i) => i % shards === shard);
  console.log(`${phase}: ${items.length} items a user can click, this shard ${mine.length}`);
  let n = 0;
  for (const rel of mine) {
    const name = phase === 'model' ? 'model|' + rel : 'main|' + rel; // stable names in the results
    if (phase !== 'nodata' && ++n % 10 === 0 && !(await hasData())) await loadData().catch(() => {});
    if (phase === 'model' && (await findModel()) !== modelWin) { await openModel().catch((e) => console.log('reopen: ' + e.message)); }
    const path = (phase === 'model' ? modelWin : 'main') + '|' + rel, mark = b.logs.length;
    const before = await b.page.evaluate(() => [(window.gwOpened || []).length, window.gwPicks || 0]);
    const r = await b.probe('activate ' + path);
    if (r === null || !r.startsWith('activated')) { counts.gone++; out(`GONE|${phase}|${name}|${r}`); if (r === null) await boot(phase); continue; }
    await sleep(1500);
    const wins = await b.wins();
    const after = await b.page.evaluate(() => [(window.gwOpened || []).length, window.gwPicks || 0]);
    const extra = [after[0] > before[0] ? 'page: open tab' : '', after[1] > before[1] ? 'page: file picker' : ''].filter(Boolean);
    const opened = listWins(wins).concat(extra).join('; ');
    let okInfo = '';
    if (phase !== 'nodata' && (await others()).length) { // OK with the defaults
      const k = await b.probe('ok' + keep(), 5);
      if (k && k.startsWith('ok ')) {
        counts.oks++;
        await sleep(2000);
        okInfo = `|OK in ${k.slice(3)} => ${listWins((await b.wins()) || []).join('; ')}`;
      }
    }
    await clean(phase);
    const pong = await b.probe('ping', 6), alive = await b.alive();
    const probs = b.problems(mark).map((l) => l.replace(/\s+/g, ' ').slice(0, 200));
    if (pong !== 'pong') {
      const kind = alive ? 'HANG' : 'CRASH'; counts[kind]++;
      out(`${kind}|${phase}|${name}|${opened}${okInfo}|${b.logs.slice(-6).join(' / ').replace(/\s+/g, ' ').slice(0, 600)}`);
      await b.shot(`gui-menus-${kind.toLowerCase()}-${shard}-${counts[kind]}`).catch(() => {});
      await boot(phase);
      continue;
    }
    if (probs.length) { counts.WARN++; out(`WARN|${phase}|${name}|${opened}${okInfo}|${[...new Set(probs)].slice(0, 4).join(' / ')}`); }
    else { counts.OK++; out(`OK|${phase}|${name}|${opened}${okInfo}`); }
  }
}
await b.close();
out(`SUMMARY shard ${shard}/${shards} (model window via ${modelHow}): ${JSON.stringify(counts)}`);
