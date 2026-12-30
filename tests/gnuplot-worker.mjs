// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The gretl-web project
//
// Tests web/gnuplot/gnuplot-worker.js in Node, with the small program tests/gnuplot-worker-prog.c in gnuplot's place.
//
//   node tests/gnuplot-worker.mjs <folder with gnuplot.js and gnuplot.wasm built from that program>
//
// The worker runs in a Node worker thread, so messages, structured clone and transfers are real. This file is also that thread's
// script: it sets up the names a browser's worker scope has. Node can't read a Blob synchronously, so the thread turns the test's
// { blob: bytes } into a Blob that remembers its bytes, for a FileReaderSync that returns them.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import v8 from 'node:v8';
import vm from 'node:vm';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

if (isMainThread) await runTests();
else runWorkerScope(workerData);

function runWorkerScope({ workerFile, buildDir }) {
  const bytesOfBlob = new WeakMap();
  const stats = { blobsRead: [], prompts: 0, detached: true };
  const instances = [];

  class SyncBlob extends Blob {
    constructor(bytes) {
      super([bytes]);
      bytesOfBlob.set(this, bytes);
    }
    slice(start, end) {
      return new SyncBlob(bytesOfBlob.get(this).slice(start, end));
    }
  }
  const revive = (value) => {
    if (Array.isArray(value)) return value.map(revive);
    if (!value || Object.getPrototypeOf(value) !== Object.prototype) return value;
    if (value.blob) return new SyncBlob(value.blob);
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, revive(item)]));
  };

  delete globalThis.process; // or Emscripten's code takes this for Node
  Object.assign(globalThis, {
    self: globalThis,
    WorkerGlobalScope: Object,
    location: { href: 'https://example.invalid/gnuplot-worker.js' },
    prompt: () => { stats.prompts++; return null; },
    FileReaderSync: class {
      readAsArrayBuffer(blob) {
        const bytes = bytesOfBlob.get(blob).slice();
        stats.blobsRead.push(new TextDecoder().decode(bytes));
        return bytes.buffer;
      }
    },
    importScripts: (file) => {
      vm.runInThisContext(readFileSync(join(buildDir, file), 'utf8'), { filename: file });
      const create = globalThis.createGnuplot;
      let calls = 0;
      globalThis.createGnuplot = async (options) => {
        // The first start is slow, so that jobs would overtake it if they didn't wait for each other.
        if (!calls++) await new Promise((resolve) => setTimeout(resolve, 200));
        const instance = await create(options);
        instances.push(new WeakRef(instance.FS));
        return instance;
      };
    },
    postMessage: (message, transfer) => {
      parentPort.postMessage(message, transfer);
      for (const { data } of message.files ?? []) if (data.length) stats.detached = false; // a transferred array is empty here
    },
  });
  console.log = (text) => parentPort.postMessage({ console: 'log', text });
  console.warn = (text) => parentPort.postMessage({ console: 'warn', text });

  vm.runInThisContext(readFileSync(workerFile, 'utf8'), { filename: workerFile });

  parentPort.on('message', async (message) => {
    if (message.type !== 'test-stats') return void globalThis.onmessage({ data: revive(message) });
    v8.setFlagsFromString('--expose-gc');
    const gc = vm.runInNewContext('gc');
    for (let i = 0; i < 5; i++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      gc();
    }
    parentPort.postMessage({ stats: { ...stats, created: instances.length, alive: instances.filter((ref) => ref.deref()).length } });
  });
}

async function runTests() {
  const buildDir = process.argv[2];
  if (!buildDir) {
    console.log('usage: node tests/gnuplot-worker.mjs <folder with gnuplot.js and gnuplot.wasm>');
    process.exit(2);
  }
  const workerFile = join(dirname(fileURLToPath(import.meta.url)), '../web/gnuplot/gnuplot-worker.js');
  const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { workerFile, buildDir } });

  const finish = (problem) => {
    console.log(problem ? `FAIL gnuplot worker: ${problem}` : 'PASS gnuplot worker');
    process.exit(problem ? 1 : 0);
  };
  const timer = setTimeout(() => finish('no answer within 60 s'), 60000);

  const answers = [];
  const consoleLines = [];
  const waiting = new Map();
  let gotStats;
  worker.on('error', (error) => finish(`the worker died: ${error.stack}`));
  worker.on('message', (message) => {
    if (message.console) consoleLines.push(`${message.console}: ${message.text}`);
    else if (message.stats) gotStats(message.stats);
    else {
      answers.push(message);
      waiting.get(message.id)?.(message);
    }
  });

  let failures = 0;
  const check = (name, actual, expected) => {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    if (!ok) failures++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`}`);
  };

  const bytes = (text) => new TextEncoder().encode(text);
  const text = (data) => new TextDecoder().decode(data);
  let lastId = 0;
  const run = (steps, extra = {}) => new Promise((resolve) => {
    const id = ++lastId;
    waiting.set(id, resolve);
    worker.postMessage({
      type: 'job', id, args: ['gnuplot', ...steps], cwd: '/work', env: {}, dirs: [], files: [], mounts: [], ...extra,
    });
  });
  // The files of an answer as { path: text }, without the program's report, and the report's lines.
  const outputs = (answer) => Object.fromEntries(
    (answer.files ?? []).filter(({ path }) => path !== '/work/report.txt').map(({ path, data }) => [path, text(data)]));
  const report = (answer) => text(answer.files?.find(({ path }) => path === '/work/report.txt')?.data ?? bytes('')).split('\n').slice(0, -1);

  // Jobs before init, and one after another. The first is the slowest to start.
  const early = [run(['alloc:64', 'write:/tmp/a:1']), run(['read:/tmp/a']), run(['exit:2'])];
  await new Promise((resolve) => setTimeout(resolve, 100));
  check('jobs wait for init', answers.length, 0);
  worker.postMessage({ type: 'init', module: new WebAssembly.Module(readFileSync(join(buildDir, 'gnuplot.wasm'))) });
  const [first, second] = await Promise.all(early);
  check('queued jobs run in order', answers.map(({ id }) => id), [1, 2, 3]);
  check('memory can grow', report(first).includes('alloc=1'), true);
  check('each job has a file system of its own', report(second)[2]?.startsWith('/tmp/a: No such file'), true);

  // Exit status
  const statuses = await Promise.all(['return:0', 'return:3', 'exit:7', 'exit:255', 'exit:256', 'exit:-1'].map((step) => run([step])));
  check('exit status', statuses.map(({ type, status }) => `${type} ${status}`),
    ['done 0', 'done 3', 'done 7', 'done 255', 'done 0', 'done 255']);

  // Files. "patch" keeps the size, and must be noticed even where the worker let the file own its bytes.
  const given = (path, content) => ({ path, data: bytes(content) });
  const files = await run([
    'write:/out/z/new.txt:new', 'write:/out/b.txt:second', 'truncate:/out/empty-new.txt', 'append:/data/longer.txt:+', 'patch:/data/patched.txt:X',
    'patch:/data/patched-blob.txt:X', 'truncate:/data/truncated.txt', 'write:/data/rewritten.txt:same', 'remove:/data/z-gone.txt',
    'rename:/data/moved.txt:/data/moved-to.txt', 'read:/data/blob.txt', 'symlink:/data/same.txt:/out/link', 'mkdir:/out/locked',
    'write:/out/locked/f:locked', 'chmod0:/out/locked/f', 'chmod0:/out/locked', 'mtime:/data/same.txt',
  ], {
    dirs: ['/out/z', '/out'],
    files: [
      { ...given('/data/same.txt', 'same'), mtime: 1000000000000 }, given('/data/longer.txt', 'long'), given('/data/patched.txt', 'abc'),
      { path: '/data/patched-blob.txt', data: { blob: bytes('abc') } }, given('/data/truncated.txt', 'full'),
      given('/data/rewritten.txt', 'same'), given('/data/z-gone.txt', 'x'), given('/data/moved.txt', 'moved'),
      { path: '/data/blob.txt', data: { blob: bytes('from a blob') } }, given('/data/always-empty.txt', ''),
    ],
  });
  check('new, changed and truncated files are returned, unchanged ones and links are not', outputs(files), {
    '/data/longer.txt': 'long+', '/data/moved-to.txt': 'moved', '/data/patched-blob.txt': 'Xbc', '/data/patched.txt': 'Xbc',
    '/data/truncated.txt': '', '/out/b.txt': 'second', '/out/empty-new.txt': '', '/out/locked/f': 'locked', '/out/z/new.txt': 'new',
  });
  const paths = files.files?.map(({ path }) => path) ?? [];
  check('files are sorted by path', paths, [...paths].sort());
  check('file data are Uint8Arrays', files.files?.every(({ data }) => data instanceof Uint8Array), true);
  check('removed files are listed, sorted', files.removed, ['/data/moved.txt', '/data/z-gone.txt']);
  check('a file from a Blob is readable', report(files).includes('/data/blob.txt=from a blob'), true);
  check('mtime is set', report(files).includes('mtime /data/same.txt=1000000000'), true);

  // Mounts
  const blob = (name, content) => ({ name, data: { blob: bytes(content) } });
  const mounted = await run([
    'read:/usr/share/fonts/a.ttf', 'read:/usr/share/fonts/deep/er/b.ttf', 'read:/etc/fonts/fonts.conf', 'append:/etc/fonts/fonts.conf:x',
    'write:/etc/fonts/new:x', 'remove:/etc/fonts/fonts.conf', 'read:/etc/fonts/fonts.conf',
  ], {
    mounts: [
      { at: '/usr/share/fonts', blobs: [blob('a.ttf', 'A'), blob('deep/er/b.ttf', 'B'), blob('unread.ttf', 'C')] },
      { at: '/etc/fonts', blobs: [blob('fonts.conf', 'conf')] },
    ],
  });
  const seen = report(mounted);
  check('mounted files, also nested ones, are readable', [seen[2], seen[3], seen[4]],
    ['/usr/share/fonts/a.ttf=A', '/usr/share/fonts/deep/er/b.ttf=B', '/etc/fonts/fonts.conf=conf']);
  check('mounts are read-only', [seen.at(-1), /^\/etc\/fonts\/new: /.test(seen.at(-2))], ['/etc/fonts/fonts.conf=conf', true]);
  check('mounted files are not returned', [outputs(mounted), mounted.removed], [{}, []]);

  // What the program sees when it starts
  const start = await run([], {
    args: ['/usr/bin/gnuplot', 'cwd', 'isdir:/x/y/z', 'isdir:/x', 'env:GNUTERM', 'env:HOME', 'env:USER', 'early', 'stdin', 'longjmp', 'write:here.txt:1'],
    cwd: '/work', dirs: ['/x/y/z', '/x/', '/x/y'], env: { GNUTERM: 'png', HOME: '/home/me', EARLY: 'yes' },
  });
  check('argv, cwd, dirs, env, empty stdin, longjmp', report(start), [
    'argc=11', 'argv0=/usr/bin/gnuplot', 'cwd=/work', 'isdir /x/y/z=1', 'isdir /x=1', 'env GNUTERM=png', 'env HOME=/home/me',
    'env USER=web_user', 'early=yes', 'stdin eof=1 error=0 tty=0', 'longjmp ok',
  ]);
  check('a relative path is under cwd', outputs(start), { '/work/here.txt': '1' });

  // The end of the run
  for (const end of ['exit:4', 'return:4']) {
    const answer = await run(['open:/tmp/unclosed:buffered', 'atexit:/tmp/late', end]);
    check(`atexit output and unflushed files are there after ${end}`, [answer.status, outputs(answer)],
      [4, { '/tmp/late': 'from atexit', '/tmp/unclosed': 'buffered' }]);
  }
  consoleLines.length = 0;
  await run(['say:one\ntwo', 'complain:oops']);
  check('stdout and stderr go to the console', consoleLines.sort(), ['log: [gnuplot] one', 'log: [gnuplot] two', 'warn: [gnuplot] oops']);

  // Crashes
  for (const crash of ['abort', 'trap', 'segv']) {
    const [bad, good] = await Promise.all([run(['write:/tmp/lost:x', crash]), run(['write:/tmp/kept:y'])]);
    const { message } = bad;
    check(`${crash} fails the job (${message})`, [Object.keys(bad), bad.type, typeof message, /^gnuplot crashed: [^\n]+$/.test(message)],
      [['type', 'id', 'message'], 'failed', 'string', true]);
    check(`a job after ${crash} works`, [good.type, outputs(good)], ['done', { '/tmp/kept': 'y' }]);
  }

  // Bad jobs
  const bad = {
    'relative file': { files: [given('data.txt', 'x')] },
    '.. in a file': { files: [given('/data/../etc/x', 'x')] },
    'file with an empty part': { files: [given('/data//x', 'x')] },
    'file that is a directory': { files: [given('/tmp', 'x')] },
    'file in /dev': { files: [given('/dev/shm/x', 'x')] },
    'file data of a wrong type': { files: [{ path: '/x', data: 'text' }] },
    'relative cwd': { cwd: 'work' },
    '.. in cwd': { cwd: '/work/..' },
    'no cwd': { cwd: undefined },
    'cwd that is a file': { cwd: '/f', files: [given('/f', 'x')] },
    'relative dir': { dirs: ['x'] },
    '.. in a dir': { dirs: ['/a/../b'] },
    'relative mount': { mounts: [{ at: 'fonts', blobs: [] }] },
    '.. in a mount': { mounts: [{ at: '/fonts/..', blobs: [] }] },
    '.. in a mounted name': { mounts: [{ at: '/fonts', blobs: [blob('../x', 'x')] }] },
    'absolute mounted name': { mounts: [{ at: '/fonts', blobs: [blob('/x', 'x')] }] },
    'file inside a mount': { mounts: [{ at: '/fonts', blobs: [] }], files: [given('/fonts/x', 'x')] },
    'no program name': { args: [] },
  };
  for (const [name, extra] of Object.entries(bad)) {
    const answer = await run(['return:0'], extra);
    check(`bad job: ${name} (${answer.message})`, answer.type, 'failed');
  }
  check('a job after bad ones works', (await run(['return:0'])).status, 0);

  const stats = await new Promise((resolve) => {
    gotStats = resolve;
    worker.postMessage({ type: 'test-stats' });
  });
  check('file data are transferred, not copied', stats.detached, true);
  check('mounted files are read only when needed', [stats.blobsRead.includes('A'), stats.blobsRead.includes('C')], [true, false]);
  check('no prompt appears', stats.prompts, 0);
  check(`no instance outlives its job (${stats.created} created)`, stats.alive, 0);
  check('every job got one answer', answers.length, lastId);

  clearTimeout(timer);
  finish(failures ? `${failures} check(s) failed` : '');
}
