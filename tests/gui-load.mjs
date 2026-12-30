// P8b: download size and first-load time of one or more built sites. Usage: gui-load.mjs <label>=<site dir>...
// Serves each site gzipped, as GitHub Pages does, and loads it in headless Chrome with an empty cache and profile.
//   start: page opened -> gretl's main window is up (window.gretlReady)
//   plot:  first gnuplot run after that (a small pngcairo plot), including any download; plot 2: the next run
// Two networks: 25 Mbit/s with 40 ms delay, and unlimited (local). The limit applies to what the page fetches (the
// .wasm files and the image), not to worker scripts (app.js, gnuplot.js). Sites alternate; medians of ROUNDS runs.
import fs from 'fs'; import http from 'http'; import path from 'path'; import zlib from 'zlib';
const GW = process.env.GW, ROUNDS = +(process.env.ROUNDS || 3);
const puppeteer = (await import(GW + '/node25/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')).default;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm' };
const sites = await Promise.all(process.argv.slice(2).map(async (a) => {
  const label = a.slice(0, a.indexOf('=')), dir = a.slice(a.indexOf('=') + 1), files = new Map(), got = [];
  for (const f of fs.readdirSync(dir, { recursive: true })) {
    const p = path.join(dir, f); if (fs.statSync(p).isDirectory()) continue;
    const d = fs.readFileSync(p); files.set('/' + f, { raw: d.length, gz: zlib.gzipSync(d, { level: 6 }) });
  }
  const srv = http.createServer((q, r) => {
    const u = q.url.split('?')[0], f = files.get(u === '/' ? '/index.html' : u);
    if (!f) { r.writeHead(404); return r.end(); }
    got.push([u, f.gz.length]);
    r.writeHead(200, { 'content-type': types[path.extname(u)] || 'application/octet-stream', 'content-encoding': 'gzip', 'content-length': f.gz.length });
    r.end(f.gz);
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  return { label, files, got, srv, port: srv.address().port, t: {} };
}));
const mb = (n) => (n / 1e6).toFixed(2).padStart(6);
for (const s of sites) {
  console.log(`${s.label}: files (MB raw, MB gzip)`);
  for (const [f, x] of [...s.files].sort((a, b) => b[1].raw - a[1].raw)) if (x.raw > 5e4) console.log(`  ${mb(x.raw)} ${mb(x.gz.length)}  ${f}`);
}
const measure = async (s, net) => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu', '--no-proxy-server', '--window-size=1280,800'] });
  try {
    const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 800 });
    if (net) { const c = await page.createCDPSession(); await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', { offline: false, latency: net.ms, downloadThroughput: net.mbit * 1e6 / 8, uploadThroughput: net.mbit * 1e6 / 8 }); }
    s.got.length = 0;
    const t0 = performance.now();
    await page.goto(`http://127.0.0.1:${s.port}/index.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.gretlReady, { polling: 50, timeout: 120000 });
    const start = performance.now() - t0, bytes = s.got.reduce((a, x) => a + x[1], 0);
    const plots = await page.evaluate(async () => {
      k.writeFile('/tmp/l.gp', new TextEncoder().encode("set terminal pngcairo\nset output '/tmp/l.png'\nplot sin(x)\nset output\n"));
      const prev = k.onExit, l = [];
      for (let i = 0; i < 2; i++) {
        const t = performance.now();
        const st = await new Promise((ok) => { k.onExit = (p, status, why) => { prev(p, status, why); if (p.name === 'gnuplot') ok(status); }; k.run(['/usr/bin/gnuplot', '/tmp/l.gp']); });
        if (st !== 0 || !k.readFile('/tmp/l.png')) throw new Error('gnuplot failed: ' + st);
        l.push(performance.now() - t);
      }
      return l;
    });
    return { start, bytes, plot: plots[0], plot2: plots[1], all: s.got.reduce((a, x) => a + x[1], 0) };
  } finally { await browser.close(); }
};
const median = (l) => l.slice().sort((a, b) => a - b)[l.length >> 1];
for (const [name, net] of [['25 Mbit/s', { mbit: 25, ms: 40 }], ['unlimited', null]]) {
  const runs = new Map(sites.map((s) => [s, []]));
  for (let i = 0; i < ROUNDS; i++) for (const s of i % 2 ? sites.slice().reverse() : sites) runs.get(s).push(await measure(s, net));
  console.log(`\n${name}, median of ${ROUNDS} (all start values)`);
  for (const [s, l] of runs) {
    const m = (key) => (median(l.map((x) => x[key])) / 1000).toFixed(2) + ' s';
    console.log(`  ${s.label.padEnd(7)} start ${m('start')} (${l.map((x) => (x.start / 1000).toFixed(2)).join(' ')}), first plot ${m('plot')}, plot 2 ${m('plot2')}; downloaded to start ${mb(l[0].bytes).trim()} MB, with a plot ${mb(l[0].all).trim()} MB`);
  }
}
for (const s of sites) s.srv.close();
