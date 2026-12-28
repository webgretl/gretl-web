// P11: text copied in gretl reaches the system clipboard. In headless Chrome:
//  1. A script opens in gretl's editor (GtkSourceView); Ctrl+A, Ctrl+C there. GTK's copy sets the CLIPBOARD
//     owner, the wrapped GDK function (runtime/gw-app.c) reads the text back and sends "clip\n<text>" to the
//     page, which writes it with navigator.clipboard.writeText. Required: the page got the editor's text
//     (window.gwCopied) and the system clipboard holds it (read back with clipboard-read permission).
//  2. The page side alone: an RTF copy ("{\rtf...") is offered as an .rtf download instead.
// Screenshot: $GW/t/gui-clipboard.png. Exit code 0 = pass.
import fs from 'fs';
const GW = process.env.GW;
const { boot, sleep } = await import(GW + '/port/tests/driver.mjs');
const T = GW + '/t', LOG = T + '/gui-clipboard.log';
process.env.GW_LOG = LOG; fs.writeFileSync(LOG, '');
const fail = async (b, msg) => { console.log('FAIL ' + msg); console.log(b.logs.filter(l => /rror|CRITICAL|!!|W!|abort|clip|selection/i.test(l)).slice(0, 40).join('\n')); await b.page.screenshot({ path: T + '/gui-clipboard.png' }); await b.close(); process.exit(1); };
const ready = async (b) => { for (let t = 0; t < 240; t++) { if (await b.page.evaluate(() => !!window.gretlReady)) return; await sleep(500); } await fail(b, 'gretl not ready'); };
const wins = (b) => b.page.evaluate(() => k.display.wins.filter(w => w.visible && w.w >= 200 && w.h >= 150).map(w => ({ x: w.x, y: w.y, w: w.w, h: w.h })));
const ctrl = async (b, key) => { await b.page.keyboard.down('Control'); await b.page.keyboard.press(key); await b.page.keyboard.up('Control'); await sleep(300); };

const MARK = 'gw-clipboard-test 4711';
const dir = fs.mkdtempSync(T + '/clip-'), INP = dir + '/gw-clip.inp';
fs.writeFileSync(INP, `# ${MARK}\nnulldata 3\n`);

const b = await boot(GW + '/gui-out', 'index.html', { w: 1024, h: 768, log: false });
await b.browser.defaultBrowserContext().overridePermissions(new URL(b.page.url()).origin,
  ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']);
await ready(b);

// 1. copy in gretl's script editor
await (await b.page.$('#pick')).uploadFile(INP);
let w0 = await wins(b), w1 = w0;
for (let t = 0; t < 60 && w1.length <= w0.length; t++) { await sleep(500); w1 = await wins(b); }
if (w1.length <= w0.length) await fail(b, 'the script editor did not open');
const ed = w1[w1.length - 1];
await b.page.mouse.click(ed.x + ed.w / 2, ed.y + Math.min(ed.h - 20, 150)); await sleep(300);
await ctrl(b, 'a'); await ctrl(b, 'c');
let copied = [];
for (let t = 0; t < 20 && !copied.length; t++) { await sleep(250); copied = await b.page.evaluate(() => [...window.gwCopied]); }
await b.page.screenshot({ path: T + '/gui-clipboard.png' });
if (!copied.length) await fail(b, 'no copy reached the page (window.gwCopied is empty)');
if (!copied.some(c => c.includes(MARK))) await fail(b, `the page got other text: ${JSON.stringify(copied).slice(0, 200)}`);
console.log(`page got ${copied.length} copy request(s): ${JSON.stringify(copied[copied.length - 1]).slice(0, 80)}`);
await sleep(500);
const sys = await b.page.evaluate(() => navigator.clipboard.readText().catch(e => 'ERR ' + e.message));
if (!sys.includes(MARK)) await fail(b, `system clipboard: ${JSON.stringify(sys).slice(0, 200)}`);
console.log('system clipboard holds the copied text');

// 2. RTF: offered as a file
await b.page.evaluate(() => k.writeFile('/tmp/.gw-req/test-rtf', new TextEncoder().encode('clip\n{\\rtf1 test}')));
await sleep(500);
const note = await b.page.evaluate(() => { const t = document.getElementById('toast'); return t.hidden ? '' : t.textContent; });
if (!/RTF.*Download \.rtf/s.test(note)) await fail(b, `no RTF notice: "${note}"`);
console.log('RTF notice: ' + note);
console.log('PASS clipboard');
await b.close();
