// The page around gretl's GUI (P12): loading, files to and from the computer, persistence.
// Adapted from the GIMP port's web/app.js (its loader, IndexedDB store, "My files" list and file hand-over);
// gretl-specific: which files are kept, and "open" goes to gretl's own drop handler (runtime/gw-app.c).
'use strict';
(async () => {
  const $ = (id) => document.getElementById(id);
  const HOME = '/home/user', WORK = HOME + '/gretl';   // gretl's working directory (gretl_workdir)
  const say = (t) => { $('msg').textContent = t; };

  // ---- Mac Ctrl+click = right-click (owner request, 2026-12-28). The port's gw-display.js sends it to GTK as
  // button 1 + Control, which toggles the selection, and gretl's right_click() only accepts Ctrl+button 1 on
  // __APPLE__ builds. So, on a Mac, a primary-button press with Ctrl (and without Cmd) is re-sent to the
  // display as a plain button-3 press. Cmd+click is untouched (gw-display maps Cmd to Control = multi-select).
  // The release needs no remap: the display releases whatever buttons it holds. ?mac=1 / ?mac=0 overrides
  // the platform test (for testing on other systems).
  (() => {
    const q = new URLSearchParams(location.search).get('mac');
    const isMac = q ? q === '1' : /Mac|iPhone|iPad/.test(navigator.platform || '');
    if (!isMac) return;
    window.addEventListener('pointerdown', (e) => {
      if (!e.isTrusted || e.button !== 0 || !e.ctrlKey || e.metaKey || !e.target.closest || !e.target.closest('#s')) return;
      e.stopImmediatePropagation(); e.preventDefault();
      const init = {}; for (const k of ['bubbles', 'cancelable', 'composed', 'clientX', 'clientY', 'screenX', 'screenY',
        'pointerId', 'pointerType', 'isPrimary', 'width', 'height', 'pressure', 'tiltX', 'tiltY', 'shiftKey', 'altKey']) init[k] = e[k];
      e.target.dispatchEvent(new PointerEvent('pointerdown', { ...init, button: 2, buttons: 2, ctrlKey: false, metaKey: false }));
    }, true);
  })();

  // ---- can this browser run it?
  if (!('Suspending' in WebAssembly) || !('promising' in WebAssembly)) {
    say('This browser is too old for gretl: it lacks WebAssembly stack switching (JSPI). Use Chrome or Edge 137, Firefox 153, Safari 27, or newer.');
    $('prog').hidden = true;
    return;
  }

  // ---- download with progress (sizes from Content-Length when the server sends it)
  let got = 0; const sizes = {};
  const fetched = async (name) => {
    const r = await fetch(name);
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    sizes[name] = +r.headers.get('content-length') || 0;
    const count = r.clone().body.getReader();
    (async () => {
      for (let c; !(c = await count.read()).done;) {
        got += c.value.byteLength; const total = Object.values(sizes).reduce((a, b) => a + b, 0);
        if (total) $('prog').value = Math.min(1, got / total);
        say(`Loading gretl… ${(got / 1e6).toFixed(0)}${total ? ' of ' + (total / 1e6).toFixed(0) : ''} MB`);
      }
    })().catch(() => {});
    return r;
  };
  let module, image;
  try {
    [module, image] = await Promise.all([
      fetched('app.wasm').then((r) => WebAssembly.compileStreaming(r)),
      fetched('root.img').then((r) => r.blob()).then((b) => GWeb.openImage(b))]);
  } catch (e) {
    console.error(e);
    say('gretl could not be loaded: ' + e.message);
    $('again').hidden = false; $('again').onclick = () => location.reload();
    return;
  }

  // ---- settings and files survive a reload (this browser only)
  const store = await (async () => {
    try {
      const db = await new Promise((ok, no) => { const r = indexedDB.open('gretl-web', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
      const tx = (mode, f) => new Promise((ok, no) => { const t = db.transaction('files', mode), q = f(t.objectStore('files')); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); });
      return { all: async () => { const [ks, vs] = [await tx('readonly', (s) => s.getAllKeys()), await tx('readonly', (s) => s.getAll())]; return ks.map((k, i) => [k, vs[i]]); },
        put: (k, v) => tx('readwrite', (s) => s.put(v, k)), del: (k) => tx('readwrite', (s) => s.delete(k)), clear: () => tx('readwrite', (s) => s.clear()) };
    } catch (e) { return null; }
  })();
  // kept: gretl's settings (~/.gretl2rc), its working directory, installed function packages, and the user's
  // own files elsewhere in the home folder. Not kept: gretl's scratch files (~/.gretl: plots, sessions, pid).
  const keep = (p) => (p === HOME + '/.gretl2rc' || p.startsWith(WORK + '/') || p.startsWith(HOME + '/.gretl/functions/') ||
    (p.startsWith(HOME + '/') && !p.slice(HOME.length + 1).startsWith('.'))) && !/(\.tmp|~)$|\/(gretltmp|gpttmp|gptout|gptinp)[^/]*$/.test(p);
  // what "My files" lists: the visible files in the home folder
  const visible = (p) => p.startsWith(HOME + '/') && !/\/\./.test(p.slice(HOME.length)) && !/(\.tmp|~)$/.test(p);

  // ---- the machine
  const screen = $('s');
  const display = new GWeb.Display(screen);
  let gnuplot = null; // gnuplot's compiled module, once downloaded (below)
  const isGnuplot = (argv) => argv[0].split('/').pop() === 'gnuplot';
  const kernel = new GWeb.Kernel(display, { image,
    programs: () => ({ js: 'app.js', module }),   // gnuplot is not one of these: see below
    env: { HOME, USER: 'user', FONTCONFIG_PATH: '/etc/fonts', XDG_DATA_DIRS: '/usr/share', GDK_BACKEND: 'broadway' } });
  window.k = kernel; // handy in the console, and used by the tests
  // P9: the port's runtime has no waitpid(). A program gretl runs and waits for (gnuplot: runtime/gw-spawn.c)
  // learns that the child has exited when the child's pipe closes; its exit status is written here first, to
  // /tmp/.gw-exit/<pid>. Files and pipe events reach a process through the same ordered queue, so the parent
  // has the file when it sees the pipe close. gretl itself (pid of the page's run) is left out.
  const exited = kernel.exited.bind(kernel);
  kernel.exited = (p, status, why) => {
    if (kernel.procs.get(p.pid) === p && p !== gretl)
      kernel.fsOp(null, { k: 'fs', op: 'write', path: '/tmp/.gw-exit/' + p.pid, d: new TextEncoder().encode(String(status | 0)), mtime: Date.now() });
    return exited(p, status, why);
  };
  // P8b, P8c: gnuplot is a separate program, with a worker of its own (gnuplot/gnuplot-worker.js, MIT, our code; its
  // messages: docs/notes/gnuplot-worker-spec.md). gretl's request to start it becomes a job: the command line and copies
  // of the files gretl has written. The answer, the files gnuplot wrote and its exit status, goes back to gretl through
  // the kernel's file system. The module is downloaded for the first plot. Meanwhile a stand-in holds the process's
  // place, so that the kernel's ordinary exit path works for it.
  let gnuplotLoading = null, plotter = null;
  const jobs = new Map(); // job id = pid -> stand-in process
  const loadGnuplot = () => (gnuplot ? Promise.resolve() : gnuplotLoading || (gnuplotLoading = WebAssembly.compileStreaming(fetch('gnuplot/gnuplot.wasm'))
    .then((m) => { gnuplot = m; }).finally(() => { gnuplotLoading = null; })));
  const alive = (p) => kernel.procs.get(p.pid) === p;
  const gnuplotFails = (p, status, message, why) => {
    if (!alive(p)) return;
    if (p.stderr) kernel.writeFile(p.stderr, new TextEncoder().encode(message));
    kernel.exited(p, status, why);
  };
  const stopPlotter = (why) => {
    if (plotter) plotter.terminate();
    plotter = null;
    const l = [...jobs.values()]; jobs.clear();
    for (const p of l) gnuplotFails(p, 139, 'gnuplot stopped unexpectedly.', why);
  };
  const answered = ({ data: m }) => {
    const p = jobs.get(m.id);
    if (!p) return;
    jobs.delete(m.id);
    if (!alive(p)) return;
    if (m.type !== 'done') { gnuplotFails(p, 139, 'gnuplot stopped unexpectedly: ' + m.message, m.message); return; }
    for (const f of m.files) kernel.fsOp(p, { k: 'fs', op: 'write', path: f.path, d: f.data, mtime: Date.now() });
    for (const path of m.removed) kernel.fsOp(p, { k: 'fs', op: 'unlink', path });
    kernel.exited(p, m.status);
  };
  // What gnuplot can read of the read-only image: fonts, fontconfig's settings, gretl's plot styles.
  const mounts = ['/usr/share/fonts', '/etc/fonts', '/usr/share/fontconfig', '/gretl/share/gretl/data/gnuplot', '/gretl/share/gretl/data/plotbars']
    .map((at) => ({ at, blobs: image.index.filter((f) => f.s !== undefined && f.p.startsWith(at + '/'))
      .map((f) => ({ name: f.p.slice(at.length + 1), data: image.blob.slice(image.base + f.o, image.base + f.o + f.s) })) }))
    .filter((m) => m.blobs.length);
  // Everything gretl has written, except the requests to this page. A large file goes only if the command line or a script
  // on it names it, so that a big data set isn't copied for every plot.
  const jobFiles = (argv) => {
    const all = [...kernel.files.values()].filter((o) => o.op === 'write' && !/^\/tmp\/\.gw-/.test(o.path));
    const text = argv.join('\n') + argv.slice(1).map((a) => { const d = kernel.readFile(a); return d && d.length < 4e6 ? new TextDecoder().decode(d) : ''; }).join('\n');
    return all.filter((o) => o.d.length < 4e6 || text.includes(o.path.split('/').pop()))
      .map((o) => ({ path: o.path, data: kernel.wire(o).b || kernel.readFile(o.path), mtime: o.mtime })); // readFile: o.d can be an Int8Array
  };
  const run = kernel.run.bind(kernel);
  kernel.run = (argv, opts = {}) => {
    if (!isGnuplot(argv)) return run(argv, opts);
    const pid = opts.pid || kernel.nextPid++, env = { ...kernel.env, ...opts.env };
    const p = { pid, name: 'gnuplot', argv, stderr: env.GW_STDERR, pipes: new Set((opts.fds || []).map((f) => f.id)), post() {}, event() {},
      worker: { terminate() { if (jobs.delete(pid)) stopPlotter('stopped with another gnuplot'); } } }; // ended from outside while running
    kernel.procs.set(pid, p);
    const slow = gnuplot ? 0 : setTimeout(() => { if (!toastClosed) toast('Loading gnuplot for the first plot…'); }, 700);
    loadGnuplot().then(() => {
      if (!alive(p)) return;
      if (!plotter) {
        plotter = new Worker('gnuplot/gnuplot-worker.js');
        plotter.onmessage = answered;
        plotter.onerror = (e) => { e.preventDefault(); stopPlotter(e.message || 'the worker could not be loaded'); };
        plotter.postMessage({ type: 'init', module: gnuplot });
      }
      jobs.set(pid, p);
      plotter.postMessage({ type: 'job', id: pid, args: argv, cwd: opts.cwd || HOME, env, mounts, files: jobFiles(argv),
        dirs: ['/tmp', WORK, ...[...kernel.files.values()].filter((o) => o.op === 'mkdir').map((o) => o.path)] });
    }, (e) => gnuplotFails(p, 127, 'gnuplot could not be loaded. Check your internet connection and try again.', 'not loaded: ' + e.message))
      .finally(() => clearTimeout(slow));
    return p;
  };
  if (store) try { for (const [path, d] of await store.all()) if (keep(path)) kernel.remember({ k: 'fs', op: 'write', path, d, mtime: Date.now() }); } catch (e) { console.warn(e); }

  let gretl = null, poll;
  const waiting = [];
  const request = (what, arg) => { if (gretl) gretl.event({ type: 79, text: what + '\n' + arg }); };
  window.gwRequest = request; // for the tests (P13: "test <command>", runtime/gw-test.c)
  const start = () => {
    say('Starting gretl…'); $('prog').removeAttribute('value'); $('again').hidden = true;
    gretl = kernel.run(['/usr/bin/gretl']);
    clearInterval(poll);
    poll = setInterval(() => { // ready: gretl's main window is up
      if (!display.wins.some((w) => w.visible && w.painted && w.w >= 300 && w.h >= 200)) return;
      clearInterval(poll); $('boot').hidden = true; $('bar').hidden = false; window.gretlReady = true;
      screen.focus({ preventScroll: true });
      for (const f of waiting.splice(0)) request('open', f);
    }, 100);
  };
  kernel.onExit = (p, status) => {
    if (p !== gretl) return;
    gretl = null; window.gretlReady = false;
    for (const x of [...kernel.procs.values()]) kernel.exited(x, 143);
    flush();
    $('boot').hidden = false; $('bar').hidden = true; $('files').hidden = true; $('prog').hidden = true;
    say(status ? 'gretl stopped unexpectedly. Files you saved are still under “My files” after restarting.' : 'gretl has quit.');
    $('again').hidden = false; $('again').onclick = () => { $('prog').hidden = false; start(); };
  };

  // ---- into gretl: "Open from computer" and drag and drop. The file goes into gretl's working directory
  // (so gretl's own Open dialogs find it again), then gretl opens it as a file dropped on its main window.
  const safe = (n) => n.replace(/[\/\\\0]/g, '_') || 'file';
  const bring = async (files) => {
    for (const f of files) {
      const path = WORK + '/' + safe(f.name);
      kernel.writeFile(path, new Uint8Array(await f.arrayBuffer()));
      if (window.gretlReady) request('open', path); else waiting.push(path);
    }
    screen.focus({ preventScroll: true });
  };
  // P12b: gretl's own "open" dialogs (File > Open data > User file…, Open script, Append data, …) use the same
  // browser file picker (patch 0016, runtime/gw-app.c gw_pick_file()). gretl waits for the answer: the file
  // is copied into its working directory and its path sent back ("picked"), or "pickcancel".
  let picking = false; // gretl is waiting for a file
  const answer = async (f) => {
    picking = false;
    if (!f) { request('pickcancel', ''); return; }
    const path = WORK + '/' + safe(f.name);
    kernel.writeFile(path, new Uint8Array(await f.arrayBuffer()));
    request('picked', path);
    screen.focus({ preventScroll: true });
  };
  const pick = () => { // a browser shows its file picker only shortly after a click or key press
    picking = true; window.gwPicks = (window.gwPicks || 0) + 1;
    const p = $('pick'); p.multiple = false;
    try { if (p.showPicker) p.showPicker(); else p.click(); } catch (e) {
      toast('gretl wants to open a file from your computer.', 'Choose file…', () => { picking = true; p.click(); },
        () => { if (picking) answer(null); });
      picking = 'toast';
    }
  };
  $('open').onclick = () => { if (picking) answer(null); $('pick').multiple = true; $('pick').click(); };
  $('pick').onchange = () => { const fs = [...$('pick').files]; $('pick').value = ''; if (picking) answer(fs[0]); else bring(fs); };
  $('pick').addEventListener('cancel', () => { if (picking) answer(null); });
  let depth = 0;
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragenter', (e) => { if (hasFiles(e)) { depth++; $('drop').hidden = false; } });
  addEventListener('dragleave', (e) => { if (hasFiles(e) && --depth <= 0) { depth = 0; $('drop').hidden = true; } });
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => { e.preventDefault(); depth = 0; $('drop').hidden = true; bring([...(e.dataTransfer?.files || [])]); });

  // ---- out of gretl: "My files"
  const save = (path) => {
    const d = kernel.readFile(path); if (!d) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([d])); a.download = path.split('/').pop(); a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  let toastTimer;
  let toastClosed = null; // a notice that waits for an answer (P12b): called if it goes away unanswered
  const toast = (text, action, run, onClose) => {
    const t = $('toast'), s = document.createElement('span'); s.textContent = text; t.replaceChildren(s);
    const gone = toastClosed; toastClosed = null; if (gone) gone();
    const button = (label, f, title) => Object.assign(document.createElement('button'), { className: 'act', textContent: label, title: title || '',
      onclick: () => { toastClosed = null; t.hidden = true; f(); screen.focus({ preventScroll: true }); } });
    if (action) t.append(button(action, run));
    clearTimeout(toastTimer); t.hidden = false;
    if (onClose) { toastClosed = onClose; t.append(button('✕', onClose, 'Cancel')); } // stays until answered
    else toastTimer = setTimeout(() => { t.hidden = true; }, 12000);
  };
  const own = () => [...kernel.files.values()].filter((f) => f.op === 'write' && visible(f.path) && f.d.length)
    .sort((a, b) => a.path.localeCompare(b.path));
  const size = (n) => (n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' kB' : (n / 1e6).toFixed(1) + ' MB');
  const list = () => {
    const box = $('files'), p = document.createElement('p'), ul = document.createElement('ul'), files = own();
    p.textContent = files.length ? 'Your files in gretl’s home folder (working directory: gretl/). They stay in this browser.'
      : 'Nothing here yet. Files you open from your computer, and files you save in gretl, appear here to download.';
    for (const f of files) {
      const li = document.createElement('li'), n = document.createElement('span'), s = document.createElement('small'),
        o = document.createElement('button'), g = document.createElement('button'), x = document.createElement('button');
      n.textContent = n.title = f.path.slice(HOME.length + 1); s.textContent = size(f.d.length);
      o.className = g.className = x.className = 'act'; g.textContent = 'Download'; g.onclick = () => save(f.path);
      o.textContent = 'Open'; o.title = 'Open in gretl'; // gretl's open dialogs show your computer's files (P12b)
      o.onclick = () => { $('files').hidden = true; if (picking) answer(null); request('open', f.path); screen.focus({ preventScroll: true }); };
      x.textContent = '✕'; x.title = 'Delete'; x.onclick = () => { kernel.fsOp(null, { k: 'fs', op: 'unlink', path: f.path }); list(); };
      li.append(n, s, o, g, x); ul.append(li);
    }
    box.replaceChildren(p, ul);
    if (store) {
      const r = document.createElement('button'); r.className = 'act'; r.textContent = 'Reset gretl’s settings and delete all files';
      let sure = false;
      r.onclick = async () => {
        if (!sure) { sure = true; r.textContent = 'Click again to delete everything'; return; }
        dirty.clear(); await store.clear(); location.reload();
      };
      box.append(r);
    }
  };
  $('mine').onclick = () => { const b = $('files'); if (b.hidden) list(); b.hidden = !b.hidden; if (b.hidden) screen.focus({ preventScroll: true }); };
  screen.addEventListener('pointerdown', () => { $('files').hidden = true; });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('files').hidden) { $('files').hidden = true; screen.focus({ preventScroll: true }); e.stopImmediatePropagation(); } }, true);

  // ---- persistence: what gretl (or the page) writes is copied to IndexedDB shortly after
  const dirty = new Map(); let flushTimer; // path -> data, or null for deleted
  const flush = () => { // all at once: started transactions finish even if the tab closes
    if (!store) return Promise.resolve();
    const l = [...dirty]; dirty.clear();
    return Promise.all(l.map(([p, d]) => (d ? store.put(p, d) : store.del(p)).catch((e) => console.warn('not kept:', p, e))));
  };
  window.gwFlush = flush; // for the tests
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); }); // the tab may be closing
  // ---- P10: gretl asks the page to open a URL or a file in a new tab (runtime/gw-app.c gw_open(): help links,
  // the gretl website, the PDF manuals, a plot's PDF). A request is a small file /tmp/.gw-req/<pid>-<n>:
  // "url\n<http(s) URL>" or "file\n<path>". If the browser blocks the new tab (no recent click), a notice
  // offers a button that opens it.
  const types = { pdf: 'application/pdf', html: 'text/html', htm: 'text/html', png: 'image/png', svg: 'image/svg+xml',
    txt: 'text/plain', inp: 'text/plain', csv: 'text/plain', log: 'text/plain' };
  const tab = (href, name) => { // (with 'noopener', window.open() returns null even when it worked)
    const w = window.open(href, '_blank');
    if (w) w.opener = null; else toast(`gretl wants to open ${name}`, 'Open', () => { const v = window.open(href, '_blank'); if (v) v.opener = null; });
  };
  window.gwOpened = []; // for the tests
  // ---- P11: text copied in gretl (any copy: gretl's Copy commands, Ctrl+C in a text view) arrives as a request
  // "clip\n<text>" (runtime/gw-app.c) and goes to the system clipboard. Browsers allow that only shortly after a
  // click or key press; if it is refused, a notice offers a button (a fresh click). RTF ("Copy as RTF" for
  // Word) can't be put on the clipboard by a web page, so it is offered as an .rtf file, which Word opens.
  window.gwCopied = []; // for the tests
  const toClipboard = (text) => {
    window.gwCopied.push(text);
    if (/^\{\\rtf/.test(text)) {
      toast('Copied as RTF: a web page can\'t put RTF on the clipboard. Download it as a file and open it in Word.', 'Download .rtf', () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], { type: 'application/rtf' })); a.download = 'gretl-copy.rtf'; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      });
      return;
    }
    const lines = text.split('\n').length, what = lines > 1 ? `${lines} lines` : `${text.length} characters`;
    const write = () => navigator.clipboard.writeText(text);
    (navigator.clipboard ? write() : Promise.reject(new Error('no Clipboard API'))).then(
      () => { window.gwCopied.ok = (window.gwCopied.ok || 0) + 1; },
      () => toast(`Copied in gretl (${what}). Your browser needs a click to put it on the clipboard.`, 'Copy',
        () => write().catch((e) => toast('The browser refused the clipboard: ' + e.message))));
  };
  const pageRequest = (o) => {
    kernel.fsOp(null, { k: 'fs', op: 'unlink', path: o.path });
    const req = new TextDecoder().decode(o.d), nl = req.indexOf('\n');
    const what = nl < 0 ? req : req.slice(0, nl), arg = nl < 0 ? '' : req.slice(nl + 1);
    if (what === 'clip') { toClipboard(arg); return; }
    if (what === 'pick') { pick(); return; }
    if (what === 'test') { (window.gwTest = window.gwTest || []).push(arg); return; }
    window.gwOpened.push(what + ' ' + arg);
    const dl = /^https:\/\/downloads\.sourceforge\.net\/project\/gretl\/manual\/([^/?]+)$/.exec(arg);
    if (what === 'url' && dl) { // a manual that is only offered as a download (helpfiles.c web_manual_url())
      toast(`The manual ${dl[1]} can't be shown in the browser: SourceForge only offers it as a download. `
        + 'Its download page opens in a new tab; then open the PDF from your browser\'s downloads.', 'Download', () => tab(arg, dl[1]));
    } else if (what === 'url' && /^https?:\/\//.test(arg)) tab(arg, arg);
    else if (what === 'file') {
      const d = kernel.readFile(arg), name = arg.split('/').pop(), type = types[name.split('.').pop().toLowerCase()];
      if (!d) toast(`${name} can't be opened: it isn't in gretl's files`);
      else if (!type) save(arg);  // e.g. PostScript: the browser can't show it, so download it
      else { const href = URL.createObjectURL(new Blob([d], { type })); tab(href, name); setTimeout(() => URL.revokeObjectURL(href), 600000); }
    }
  };
  kernel.onFile = (o, from) => {
    if (o.path.startsWith('/tmp/.gw-req/')) { if (o.op === 'write' && o.d && o.d.length) pageRequest(o); return; }
    if (store) {
      if (o.op === 'write' && keep(o.path)) dirty.set(o.path, o.d);
      else if (o.op === 'unlink' && keep(o.path)) dirty.set(o.path, null);
      else if (o.op === 'rename') { // a file, or a folder with everything in it
        for (const f of kernel.files.values()) {
          if (f.op !== 'write' || (f.path !== o.to && !f.path.startsWith(o.to + '/'))) continue;
          const was = o.path + f.path.slice(o.to.length);
          if (keep(was)) dirty.set(was, null);
          if (keep(f.path)) dirty.set(f.path, f.d);
        }
      }
      clearTimeout(flushTimer); flushTimer = setTimeout(flush, 800);
    }
    const path = o.op === 'rename' ? o.to : o.path;
    if (from && (o.op === 'write' || o.op === 'rename') && visible(path)) { // saved in gretl: offer the download
      clearTimeout(kernel.announce);
      kernel.announce = setTimeout(() => { const d = kernel.readFile(path); if (d && d.length) toast(`${path.split('/').pop()} saved in gretl (${size(d.length)})`, 'Download', () => save(path)); }, 400);
    }
    if (!$('files').hidden) list();
  };
  start();
})().catch((e) => { console.error(e); document.getElementById('msg').textContent = 'gretl could not start: ' + e.message; });
