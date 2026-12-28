// P8: gnuplot linked into gretl's module (runtime/gw-progs.c, argv[0] = .../gnuplot). Opens the GUI page in
// headless Chrome, writes a gnuplot script into the kernel's file system, runs /usr/bin/gnuplot as a process
// (a Worker on the same app.wasm), and checks that pngcairo wrote a PNG. Saves it as $GW/t/gui-gnuplot.png.
// Exit code 0 = pass.
import fs from 'fs';
const GW = process.env.GW;
const { boot, sleep } = await import(GW + '/port/tests/driver.mjs');
const LOG = GW + '/t/gui-gnuplot.log', PNG = GW + '/t/gui-gnuplot.png';
process.env.GW_LOG = LOG; fs.writeFileSync(LOG, '');
const b = await boot(GW + '/gui-out', 'index.html', { w: 1024, h: 768, log: false });
for (let t = 0; t < 120 && !(await b.page.evaluate(() => !!window.k)); t++) await sleep(500);
const script = [
  "set terminal pngcairo size 480,320 font 'DejaVu Sans,10'",
  "set output '/tmp/gw-test.png'",
  "set title 'gnuplot in gretl-web'",
  'plot sin(x) title "sin(x)", cos(x) title "cos(x)"',
  'set output', 'print "gnuplot done: ", GPVAL_TERM', ''].join('\n');
const r = await b.page.evaluate(async (script) => {
  const enc = new TextEncoder();
  k.writeFile('/tmp/gw-test.gp', enc.encode(script));
  const prev = k.onExit;
  const done = new Promise((res) => {
    k.onExit = (p, status, why) => { if (prev) prev(p, status, why); if (p.name === 'gnuplot') res({ status, why }); };
  });
  k.run(['/usr/bin/gnuplot', '/tmp/gw-test.gp']);
  const ex = await Promise.race([done, new Promise((res) => setTimeout(() => res({ status: 'timeout' }), 60000))]);
  const png = k.readFile('/tmp/gw-test.png');
  return { ...ex, png: png ? Array.from(png) : null };
}, script);
const lines = b.logs.filter(l => /gnuplot|rror|abort|exit/i.test(l)).slice(0, 30).join('\n');
await b.close();
console.log(`gnuplot exit: ${r.status}${r.why ? ' (' + r.why + ')' : ''}`);
console.log(lines);
const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
if (!r.png) { console.log('FAIL no /tmp/gw-test.png'); process.exit(1); }
const buf = Buffer.from(r.png); fs.writeFileSync(PNG, buf);
if (!sig.every((v, i) => buf[i] === v)) { console.log('FAIL output is not a PNG'); process.exit(1); }
const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
console.log(`PNG ${w}x${h}, ${buf.length} bytes`);
if (r.status !== 0 || w !== 480 || h !== 320) { console.log('FAIL exit status or size'); process.exit(1); }
console.log('PASS gnuplot (pngcairo) runs inside the module');
