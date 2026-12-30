// P8, P8b: gnuplot, a module of its own (gnuplot/gnuplot.wasm). Opens the GUI page in headless Chrome, writes a
// gnuplot script into the kernel's file system, runs /usr/bin/gnuplot as a process, and checks that pngcairo wrote
// a PNG (saved as $GW/t/gui-gnuplot.png). Also: the module isn't fetched before the first run; a failed download
// gives exit status 127 with a message on stderr, and the next run tries again; --version names the modified version
// and its output arrives through GW_STDOUT; the files gnuplot's licence asks for are on the site. P8c: a script error and
// a missing script give a nonzero status and a message; two plots at once both finish; a gnuplot that never ends can be
// stopped and the next one runs; no fontconfig cache or other stray files come back.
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
  const text = (p) => { const d = k.readFile(p); return d ? new TextDecoder().decode(d).trim() : null; };
  const fetches = () => performance.getEntriesByType('resource').filter((e) => /gnuplot\.wasm/.test(e.name)).length;
  const prev = k.onExit; let res;
  k.onExit = (p, status, why) => { if (prev) prev(p, status, why); if (p.name === 'gnuplot') res({ status, why }); };
  const gnuplot = async (args, env) => {
    const done = new Promise((r) => { res = r; }), t = performance.now();
    k.run(['/usr/bin/gnuplot', ...args], { env });
    const ex = await Promise.race([done, new Promise((r) => setTimeout(() => r({ status: 'timeout' }), 60000))]);
    return { ...ex, ms: Math.round(performance.now() - t) };
  };
  const early = fetches(), realFetch = window.fetch;
  window.fetch = (u, ...a) => (/gnuplot/.test(String(u)) ? Promise.reject(new TypeError('test: offline')) : realFetch(u, ...a));
  const offline = await gnuplot(['--version'], { GW_STDERR: '/tmp/gw-test.err' });
  offline.err = text('/tmp/gw-test.err');
  window.fetch = realFetch;
  k.writeFile('/tmp/gw-int8.txt', new Int8Array([49, 10])); // as GLib's mmap()ed settings file arrives; must not stop a plot
  const ex = await gnuplot(['/tmp/gw-test.gp']);
  const png = k.readFile('/tmp/gw-test.png');
  const version = await gnuplot(['--version'], { GW_STDOUT: '/tmp/gw-test.out' });
  version.out = text('/tmp/gw-test.out');
  const has = (p) => k.files.has(p) && k.files.get(p).op === 'write';
  const before = new Set(k.files.keys());
  k.writeFile('/tmp/gw-bad.gp', enc.encode('plot nosuchfunction(x)\n'));
  const bad = await gnuplot(['/tmp/gw-bad.gp'], { GW_STDERR: '/tmp/gw-bad.err' }); bad.err = text('/tmp/gw-bad.err');
  const missing = await gnuplot(['/tmp/gw-none.gp'], { GW_STDERR: '/tmp/gw-none.err' }); missing.err = text('/tmp/gw-none.err');
  const svg = (n) => k.writeFile(`/tmp/gw-${n}.gp`, enc.encode(`set term svg\nset output '/tmp/gw-${n}.svg'\nplot '/tmp/gw-data.txt' with lines\nset output\n`));
  k.writeFile('/tmp/gw-data.txt', enc.encode('1 2\n2 4\n3 3\n')); svg(1); svg(2);
  const two = await new Promise((r) => { const l = []; k.onExit = (p, status, why) => { if (prev) prev(p, status, why); if (p.name === 'gnuplot' && l.push(status) === 2) r(l); };
    k.run(['/usr/bin/gnuplot', '/tmp/gw-1.gp']); k.run(['/usr/bin/gnuplot', '/tmp/gw-2.gp']); setTimeout(() => r('timeout'), 30000); });
  const drawn = ['/tmp/gw-1.svg', '/tmp/gw-2.svg'].map((p) => /<\/svg>/.test(text(p) || ''));
  k.onExit = (p, status, why) => { if (prev) prev(p, status, why); if (p.name === 'gnuplot') res({ status, why }); };
  k.writeFile('/tmp/gw-loop.gp', enc.encode('while (1) { a = 1 }\n'));
  const stopped = new Promise((r) => { res = r; }), loop = k.run(['/usr/bin/gnuplot', '/tmp/gw-loop.gp']);
  await new Promise((r) => setTimeout(r, 1500)); const looping = k.procs.has(loop.pid);
  k.exited(loop, 137);
  const stop = { looping, ...(await stopped), next: (await gnuplot(['--version'])).status };
  const stray = [...k.files.keys()].filter((p) => !before.has(p) && !p.startsWith('/tmp/gw-') && !p.startsWith('/tmp/.gw-'));
  const job = { bad, missing, two, drawn, stop, stray, data: has('/tmp/gw-data.txt') };
  const site = {};
  for (const f of ['README.txt', 'Copyright.txt', 'LICENSE-worker.txt', 'gnuplot-6.0.6-gretl-web.patch']) site[f] = await fetch('gnuplot/' + f).then((r) => (r.ok ? r.text() : ''));
  return { ...ex, png: png ? Array.from(png) : null, early, late: fetches(), offline, version, job, site };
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
console.log(`gnuplot.wasm requests before the first run: ${r.early}, after: ${r.late}; first run ${r.ms} ms, next ${r.version.ms} ms`);
console.log(`offline: exit ${r.offline.status}, stderr "${r.offline.err}"; --version: "${r.version.out}"`);
const bad = [], j = r.job;
console.log('jobs: ' + JSON.stringify(j));
if (!j.bad.status || !/nosuchfunction|undefined function/.test(j.bad.err || '')) bad.push('script error not reported');
if (!j.missing.status || !j.missing.err) bad.push('missing script not reported');
if (String(j.two) !== '0,0' || !j.drawn.every(Boolean)) bad.push('two plots at once');
if (!j.stop.looping || j.stop.status !== 137 || j.stop.next !== 0) bad.push('stopping an endless gnuplot');
if (j.stray.length || !j.data) bad.push('stray or lost files');
if (!/MIT License/.test(r.site['LICENSE-worker.txt'])) bad.push('LICENSE-worker.txt');
if (r.early !== 0) bad.push('gnuplot was loaded before it was needed');
if (r.late !== 1) bad.push('gnuplot was not fetched exactly once');
if (r.offline.status !== 127 || !/could not be loaded/.test(r.offline.err || '')) bad.push('failed download not reported');
if (r.version.status !== 0 || r.version.out !== 'gnuplot 6.0 patchlevel 6 (modified version: gretl-web 1)') bad.push('version identification');
if (!/gretl-web\/issues/.test(r.site['README.txt']) || !/gnuplot-beta@lists/.test(r.site['README.txt'])) bad.push('README.txt: contacts');
if (!/Thomas Williams, Colin Kelley/.test(r.site['Copyright.txt'])) bad.push('Copyright.txt');
if (!/^\+const char modified_version/m.test(r.site['gnuplot-6.0.6-gretl-web.patch'])) bad.push('patch file');
if (bad.length) { console.log('FAIL ' + bad.join('; ')); process.exit(1); }
console.log('PASS gnuplot (pngcairo) runs as its own module');
