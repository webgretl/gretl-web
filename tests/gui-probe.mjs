// Helpers for the GUI tests that use gretl's test probe (runtime/gw-test.c, P13): boot the page, wait for gretl,
// send probe commands, click menu items by their label path at real screen coordinates.
import fs from 'fs';
export const GW = process.env.GW, T = GW + '/t';
const { boot, sleep } = await import(GW + '/port/tests/driver.mjs');
export { sleep };
fs.mkdirSync(T, { recursive: true });

export async function start(name, o = {}) {
  const LOG = `${T}/${name}.log`; process.env.GW_LOG = LOG; fs.writeFileSync(LOG, '');
  const b = await boot(GW + '/gui-out', 'index.html', { w: 1280, h: 800, log: false, ...o });
  const p = b.page;
  b.ready = async (s = 120) => { for (let t = 0; t < s * 2; t++) { if (await p.evaluate(() => !!window.gretlReady).catch(() => false)) return true; await sleep(500); } return false; };
  b.alive = () => p.evaluate(() => !!window.gretlReady).catch(() => false);
  // one probe command; resolves to the answer, or null after `s` seconds (gretl hung or gone)
  b.probe = async (cmd, s = 8) => {
    const n = await p.evaluate((cmd) => { const n = (window.gwTest || []).length; window.gwRequest('test', cmd); return n; }, cmd);
    for (let t = 0; t < s * 10; t++) { const r = await p.evaluate((n) => (window.gwTest || [])[n], n).catch(() => undefined); if (r !== undefined) return r; await sleep(100); }
    return null;
  };
  b.menus = async () => (await b.probe('menus') || '').split('\n').filter(Boolean).map((l) => ({ kind: l[0], path: l.slice(2) }));
  b.wins = async () => (await b.probe('wins') || '').split('\n').filter(Boolean);
  b.popups = () => p.evaluate(() => k.display.wins.filter((w) => w.visible && w.temp).length);
  // "notready": the popup isn't placed on the display yet (P14b), ask again
  b.geom = async (path) => {
    for (let t = 0; t < 10; t++) {
      const r = await b.probe('geom ' + path), m = /^geom (-?\d+) (-?\d+) (\d+) (\d+)/.exec(r || '');
      if (m) { if (r.includes('below-menubar')) b.trace?.push(r); return { x: +m[1], y: +m[2], w: +m[3], h: +m[4] }; }
      if (!(r || '').startsWith('notready')) return null;
      b.trace?.push(`geom ${path}: ${r}`); await sleep(300);
    }
    return null;
  };
  // a real mouse click on a menu item (the top-level item must be visible; submenus open by hovering)
  b.clickMenu = async (path) => {
    const parts = path.split('|');
    b.trace = [];
    await b.closeTabs(); // in a background tab the display doesn't update (no animation frames): popups get no clicks
    for (let i = 2; i <= parts.length; i++) {
      const g = await b.geom(parts.slice(0, i).join('|'));
      if (!g) return `not shown: ${parts.slice(0, i).join('|')}`;
      const x = g.x + Math.min(30, g.w / 2), y = g.y + g.h / 2;
      if (i === 2 || i === parts.length) { await p.mouse.move(x - 4, y); await p.mouse.move(x, y, { steps: 3 }); await p.mouse.click(x, y); }
      else { await p.mouse.move(x - 4, y); await p.mouse.move(x, y, { steps: 3 }); } // opens the submenu
      await sleep(i === parts.length ? 100 : 600);
      b.trace.push(`${parts[i - 1]} at ${Math.round(x)},${Math.round(y)} -> popups ${await b.popups()}`);
    }
    return null;
  };
  // headless Chrome blocks (even screenshots) while a file picker is open: cancel every picker the page shows
  b.cancelPickers = async () => { for (;;) { const c = await p.waitForFileChooser({ timeout: 0 }).catch(() => null); if (!c) return; await c.cancel().catch(() => {}); } };
  // a tab gretl opened (a manual, a link) comes to the front; screenshots of a background tab hang in headless
  // Chrome, and its timers are throttled: close the other tabs
  b.closeTabs = async () => { let n = 0; for (const q of await b.browser.pages()) if (q !== p) { n++; await q.close().catch(() => {}); } if (n) await p.bringToFront(); return n; };
  b.shot = async (n) => { await b.closeTabs(); return p.screenshot({ path: `${T}/${n}.png` }); };
  b.problems = (from = 0) => b.logs.slice(from).filter((l) => /CRITICAL|abort|RuntimeError|unreachable|!!|W!|exited|stopped/i.test(l));
  return b;
}
