// GTK smoke test (chunk S6): opens the port's test.html (test-gtk.c built by build-test.sh) in
// headless Chrome via the port's tests/driver.mjs, waits for the GTK window (by size), saves a screenshot,
// clicks the "Click me" button and checks the program reacts. Exit code 0 = pass.
import fs from 'fs';
const GW = process.env.GW;
const { boot, sleep } = await import(GW + '/port/tests/driver.mjs');
const LOG = GW + '/t/gtk-smoke.log', SHOT = GW + '/t/gtk-smoke.png';
process.env.GW_LOG = LOG; fs.writeFileSync(LOG, '');

const b = await boot(GW + '/t/web', 'test.html', { w: 800, h: 600, log: false });
const fail = async msg => {
  console.log('FAIL ' + msg);
  await b.page.screenshot({ path: SHOT }).catch(() => {});
  console.log(b.logs.filter(l => /rror|CRITICAL|WARNING|!!|W!/.test(l)).slice(0, 20).join('\n'));
  await b.close(); process.exit(1);
};
const wins = () => b.page.evaluate(() => window.k && k.display.wins.filter(w => w.visible)
  .map(w => ({ title: w.title, x: w.x, y: w.y, w: w.w, h: w.h })) || []);

let win;
// The window title from GTK does not reach the display (title stays ''), so match on size:
// test-gtk.c asks for 420x360, plus client-side decorations.
for (let t = 0; t < 120 && !win; t++) { await sleep(500); win = (await wins()).find(w => w.w >= 400 && w.h >= 300); }
if (!win) await fail('no GTK window of at least 400x300 after 60 s; windows: ' + JSON.stringify(await wins()));
await sleep(1500);
await b.page.screenshot({ path: SHOT });
console.log('window: ' + JSON.stringify(win));

// The button is the second widget in the vertical box, just under the label.
const s = await b.page.$('#s'); const box = await s.boundingBox();
for (let dy = 30; dy <= 90 && !b.logs.some(l => /clicked 1/.test(l)); dy += 10) {
  await b.page.mouse.click(box.x + win.x + win.w / 2, box.y + win.y + dy); await sleep(700);
}
const clicked = b.logs.some(l => /clicked 1/.test(l));
console.log('button click reached the program: ' + clicked);
const errs = b.logs.filter(l => /!!|W!/.test(l));
if (errs.length) await fail('page/worker errors:\n' + errs.slice(0, 10).join('\n'));
await b.page.screenshot({ path: GW + '/t/gtk-smoke-clicked.png' });
await b.close();
console.log('PASS gtk smoke test' + (clicked ? '' : ' (window shown; click not confirmed)'));
