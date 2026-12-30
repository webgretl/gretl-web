// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The gretl-web project
//
// Web worker that runs gnuplot, built as a WebAssembly program of its own.
//
// The page sends { type: 'init', module } once, then any number of { type: 'job', ... } messages. Each job is one complete run
// of the program, from start to exit, and is answered by one 'done' or 'failed' message. The messages are specified in
// docs/notes/gnuplot-worker-spec.md.

'use strict';

importScripts('gnuplot.js'); // defines createGnuplot()

const blobReader = new FileReaderSync();

let provideModule;
const compiledModule = new Promise((resolve) => { provideModule = resolve; });

// Jobs run one after another: each is chained to the end of the one before. runJob() never rejects, so the chain can't break.
let lastJob = Promise.resolve();

self.onmessage = ({ data: message }) => {
  if (message.type === 'init') provideModule(message.module);
  else if (message.type === 'job') lastJob = lastJob.then(() => runJob(message));
};

async function runJob(job) {
  try {
    const answer = await runGnuplot(await compiledModule, job);
    postMessage({ type: 'done', id: job.id, ...answer }, answer.files.map((file) => file.data.buffer));
  } catch (error) {
    postMessage({ type: 'failed', id: job.id, message: describe(error) });
  }
}

// Everything that belongs to the instance stays in this function's scope, so the instance, with its memory and file system, can be
// garbage-collected once the answer is sent.
async function runGnuplot(module, { args, cwd, env = {}, dirs = [], files = [], mounts = [] }) {
  if (!Array.isArray(args) || !args.length || !args.every((arg) => typeof arg === 'string')) {
    throw new Error('bad job: args must be strings, starting with the program name');
  }

  let status;
  const gnuplot = await createGnuplot({
    thisProgram: args[0], // argv[0]
    noInitialRun: true, // the job's files must be in place first
    // C code may read the environment as soon as the runtime starts, so fill it in before that.
    preRun: [(instance) => { Object.assign(instance.ENV, env); }],
    // Instantiating synchronously is allowed in workers. An error thrown here rejects createGnuplot()'s promise; an error in an
    // asynchronous instantiation would be lost, and the job would never end.
    instantiateWasm(imports, done) {
      done(new WebAssembly.Instance(module, imports), module);
    },
    stdin: () => null, // end of file
    print: (text) => console.log(`[gnuplot] ${text}`),
    printErr: (text) => console.warn(`[gnuplot] ${text}`),
    onExit: (code) => { status = code & 0xff; }, // exit() keeps only the low 8 bits, as on Unix
  });
  const { FS, WORKERFS } = gnuplot;

  // The mounts come first, outer ones before inner ones, so that no mount can hide something put in place earlier.
  const mountPoints = [];
  for (const { at, blobs } of mounts.toSorted((a, b) => (a.at < b.at ? -1 : 1))) {
    const dir = checkedDir(at);
    for (const { name, data } of blobs) {
      if (!isPlainPath(name)) throw new Error(`bad file name in the mount ${dir}: ${name}`);
      if (!(data instanceof Blob)) throw new Error(`bad job: ${dir}/${name} is not a Blob`);
    }
    prepare(dir, () => {
      FS.mkdirTree(dir);
      FS.mount(WORKERFS, { blobs }, dir);
    });
    mountPoints.push(dir);
  }

  for (const path of [cwd, ...dirs]) {
    const dir = checkedDir(path);
    prepare(dir, () => FS.mkdirTree(dir));
  }

  const supplied = new Map(); // path -> the contents the job gave it
  for (const { path, data, mtime } of files) {
    checkFilePath(path);
    prepare(path, () => {
      FS.mkdirTree(path.slice(0, path.lastIndexOf('/')) || '/');
      // Bytes read from a Blob may become the file itself. A Uint8Array must be copied: gnuplot might change the file in place, and
      // the original is needed afterwards to notice that.
      FS.writeFile(path, bytesOf(data), { canOwn: data instanceof Blob });
      if (mtime !== undefined) FS.utime(path, mtime, mtime);
    });
    supplied.set(path, data);
  }

  prepare(cwd, () => FS.chdir(cwd));

  // callMain() returns after exit() or main()'s return, and throws if the program crashes. The runtime calls onExit last, when the C
  // atexit functions have run and all streams are flushed and closed. The file system is plain JavaScript data and outlives that.
  try {
    gnuplot.callMain(args.slice(1));
  } catch (error) {
    throw new Error(`gnuplot crashed: ${describe(error)}`);
  }
  if (status === undefined) throw new Error('gnuplot stopped without exiting');

  return { status, ...collect(FS, supplied, new Set(['/dev', '/proc', ...mountPoints])) };
}

// Compares the file system with what the job supplied.
function collect(FS, supplied, skippedDirs) {
  const changed = [];
  const present = new Set();

  const visit = (dir) => {
    for (const name of FS.readdir(dir || '/')) {
      const path = `${dir}/${name}`;
      if (name === '.' || name === '..' || skippedDirs.has(path)) continue;
      const { mode, size } = FS.lstat(path); // lstat: links are neither followed nor returned
      if (FS.isDir(mode)) {
        FS.chmod(path, 0o700); // the program may have made it unreadable
        visit(path);
      } else if (FS.isFile(mode)) {
        present.add(path);
        FS.chmod(path, 0o600);
        const before = supplied.get(path);
        const data = FS.readFile(path);
        // A Blob is read again only if its size leaves the question open.
        if (before && (before.size ?? before.length) === size && sameBytes(bytesOf(before), data)) continue;
        changed.push({ path, data });
      }
    }
  };
  visit('');

  return {
    files: changed.sort((a, b) => (a.path < b.path ? -1 : 1)),
    removed: [...supplied.keys()].filter((path) => !present.has(path)).sort(),
  };
}

function bytesOf(data) {
  if (data instanceof Blob) return new Uint8Array(blobReader.readAsArrayBuffer(data));
  if (data instanceof Uint8Array) return data;
  throw new Error('its data is neither a Uint8Array nor a Blob');
}

function sameBytes(a, b) {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

// Paths must be in their plain form (no '.', '..' or empty parts), so that each file has one name, here and in the answer.
function isPlainPath(path) {
  return typeof path === 'string' && !path.includes('\0') && path.split('/').every((part) => part && part !== '.' && part !== '..');
}

function checkFilePath(path) {
  if (typeof path !== 'string' || path[0] !== '/' || !isPlainPath(path.slice(1))) throw new Error(`bad path: ${path}`);
  if (/^\/(dev|proc)\//.test(path)) throw new Error(`bad path: ${path} (/dev and /proc are the system's)`);
}

// Directories may be written with a slash at the end. Returns the path without it.
function checkedDir(path) {
  if (path === '/') return path;
  const dir = typeof path === 'string' && path.endsWith('/') ? path.slice(0, -1) : path;
  if (typeof dir !== 'string' || dir[0] !== '/' || !isPlainPath(dir.slice(1))) throw new Error(`bad path: ${path}`);
  return dir;
}

// Runs one step of the preparation, and names the path if it fails: Emscripten's file system errors carry only a number.
function prepare(path, step) {
  try {
    step();
  } catch (error) {
    throw new Error(`cannot set up ${path}: ${describe(error)}`);
  }
}

// One short line for the page.
function describe(error) {
  if (error?.name === 'ErrnoError') return `file system error ${error.errno}`;
  if (error instanceof WebAssembly.Exception) return 'uncaught C++ exception or longjmp';
  return String(error?.message || error).split('\n')[0].slice(0, 300);
}
