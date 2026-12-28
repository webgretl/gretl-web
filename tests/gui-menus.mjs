// P13: the menu test. Activates every sensitive item of gretl's main-window menus, once with no data and once
// with a quarterly sample dataset (data9-7.gdt), and reports which ones crash or hang gretl. Modelled on the
// GIMP port's tests/menus.mjs, but items are found and named through gretl's test probe (runtime/gw-test.c):
// the probe lists the menus with their labels and activates an item as a click would (gtk_menu_item_activate);
// tests/gui-picker.mjs shows that real clicks open the same menus. After each item: the windows that opened
// are listed, then closed (as their close button does), and gretl must answer a ping.
//   usage: node tests/gui-menus.mjs [shard count]   e.g. "0 3" = items 0, 3, 6, ... of each phase
// Result lines (stdout and $GW/t/gui-menus-<shard>.txt):
//   OK|<phase>|<path>|<windows that opened>     CRASH / HANG|<phase>|<path>|<last log lines>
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

let b;
const boot = async (phase) => {
  if (b) await b.close().catch(() => {});
  b = await start(`gui-menus-${shard}`);
  if (!(await b.ready())) throw new Error('gretl not ready after boot');
  b.cancelPickers(); // the open dialogs show the browser's picker (P12b); cancelled at once
  await sleep(1500);
  if (phase === 'data') await loadData();
};
const hasData = async () => (await b.menus()).some((i) => /^main\|Model\|Ordinary Least Squares/.test(i.path) && i.kind === 'S');
const loadData = async () => {
  await b.page.evaluate((f) => window.gwRequest('open', f), DATA);
  for (let t = 0; t < 20; t++) { await sleep(500); if (await hasData()) return; }
  throw new Error('could not open ' + DATA);
};
const clean = async () => { // close what the item opened; a pending browser file picker counts as cancelled
  await b.closeTabs();
  await b.page.evaluate(() => { window.gwRequest('pickcancel', ''); document.getElementById('toast').hidden = true; });
  for (let i = 0; i < 4; i++) {
    if ((await b.wins()).length <= 1) break;
    await b.page.keyboard.press('Escape'); await sleep(200);
    await b.probe('close', 5); await sleep(500);
  }
};

const counts = { OK: 0, WARN: 0, CRASH: 0, HANG: 0, gone: 0 };
for (const phase of ['nodata', 'data']) {
  await boot(phase);
  let items = (await b.menus()).filter((i) => i.kind === 'S' && !SKIP.test(i.path));
  items = [...items.filter((i) => !LAST.test(i.path)), ...items.filter((i) => LAST.test(i.path))];
  const mine = items.filter((_, i) => i % shards === shard);
  console.log(`${phase}: ${items.length} sensitive items, this shard ${mine.length}`);
  let n = 0;
  for (const it of mine) {
    const path = it.path, mark = b.logs.length;
    if (phase === 'data' && ++n % 10 === 0 && !(await hasData())) await loadData().catch(() => {});
    const before = await b.page.evaluate(() => [(window.gwOpened || []).length, window.gwPicks || 0]);
    const r = await b.probe('activate ' + path);
    if (r === null || !r.startsWith('activated')) { counts.gone++; out(`GONE|${phase}|${path}|${r}`); if (r === null) await boot(phase); continue; }
    await sleep(1500);
    const wins = await b.wins();
    const after = await b.page.evaluate(() => [(window.gwOpened || []).length, window.gwPicks || 0]);
    const extra = [after[0] > before[0] ? 'page: open tab' : '', after[1] > before[1] ? 'page: file picker' : ''].filter(Boolean);
    const opened = wins.filter((w) => !w.startsWith('main|')).map((w) => w.replace(/^\w+\|/, '')).concat(extra).join('; ');
    await clean();
    const pong = await b.probe('ping', 6), alive = await b.alive();
    const probs = b.problems(mark).map((l) => l.replace(/\s+/g, ' ').slice(0, 200));
    if (pong !== 'pong') {
      const kind = alive ? 'HANG' : 'CRASH'; counts[kind]++;
      out(`${kind}|${phase}|${path}|${opened}|${b.logs.slice(-6).join(' / ').replace(/\s+/g, ' ').slice(0, 600)}`);
      await b.shot(`gui-menus-${kind.toLowerCase()}-${shard}-${counts[kind]}`).catch(() => {});
      await boot(phase);
      continue;
    }
    if (probs.length) { counts.WARN++; out(`WARN|${phase}|${path}|${opened}|${[...new Set(probs)].slice(0, 4).join(' / ')}`); }
    else { counts.OK++; out(`OK|${phase}|${path}|${opened}`); }
  }
}
await b.close();
out(`SUMMARY shard ${shard}/${shards}: ${JSON.stringify(counts)}`);
