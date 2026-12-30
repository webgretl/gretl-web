# Specification: the gnuplot worker (P8c)

What `web/gnuplot/gnuplot-worker.js` must do. It is written from this page and the public documentation listed below, by someone
who hasn't read the GIMP WebAssembly port's code, and is released under the MIT licence.

## Purpose

gretl, in a web page, needs plots. gnuplot is compiled to a WebAssembly program of its own. For each plot the page hands
the worker one **job**: a command line and the files gnuplot may read. The worker runs gnuplot once, from start to exit, and hands
back the files it wrote and its exit status. Nothing else is shared: no display, no pipes, no live file system, no waiting for input.
This is what a desktop program sees when another program runs `gnuplot script.gp` and waits.

## The gnuplot build

`gnuplot.js` and `gnuplot.wasm` are made by Emscripten 7.0.5 with (among others) these settings:

- `-sMODULARIZE -sEXPORT_NAME=createGnuplot -sENVIRONMENT=worker -sEXIT_RUNTIME=1 -sALLOW_MEMORY_GROWTH=1`
- `-sFORCE_FILESYSTEM=1 -lworkerfs.js -sEXPORTED_RUNTIME_METHODS=FS,ENV,WORKERFS,callMain`
- `-fwasm-exceptions -sSUPPORT_LONGJMP=wasm`; no threads, no JSPI, no `--preload-file`, no pre-js.

Each job gets a **new instance** (`createGnuplot({...})`), since gnuplot, like most programs, can't be started twice in one instance.
The compiled `WebAssembly.Module` is reused (documented hook: `instantiateWasm`).

## Messages (structured clone, `postMessage`)

Page to worker:

- `{ type: 'init', module }`: first message. `module` is the compiled `WebAssembly.Module` of `gnuplot.wasm`.
- `{ type: 'job', id, args, cwd, env, dirs, files, mounts }`
  - `id`: number, returned in the answer.
  - `args`: array of strings: `args[0]` is the program name (what C calls `argv[0]`), the rest its arguments.
  - `cwd`: absolute path of the working directory; created if missing.
  - `env`: object of strings. Replaces Emscripten's defaults for the names it contains.
  - `dirs`: absolute paths of directories that must exist, possibly empty, in any order.
  - `files`: `[{ path, data, mtime }]`: files gnuplot may read, change or delete. `data` is a `Uint8Array` or a `Blob`; `mtime` in ms,
    optional. Parent directories are created as needed.
  - `mounts`: `[{ at, blobs: [{ name, data }] }]`: read-only trees (fonts, fontconfig's settings, gretl's plot styles). `at` is an
    absolute directory; `name` a relative path that may contain `/`; `data` a `Blob`. Read when needed, not copied up front
    (Emscripten's WORKERFS does this).

Worker to page, one answer per job:

- `{ type: 'done', id, status, files, removed }`
  - `status`: gnuplot's exit status (0–255).
  - `files`: `[{ path, data }]`: every regular file outside the mounts, `/dev` and `/proc` that is new, or whose contents differ from what
    the job supplied. `data`: `Uint8Array`, its buffer transferred, not copied. Sorted by path. Files that gnuplot opened and
    truncated to nothing count (empty `data`).
  - `removed`: paths of supplied files that no longer exist, sorted.
- `{ type: 'failed', id, message }`: gnuplot crashed or couldn't be started (a trap, an abort, a bad job). `message` is short and readable.
  Files written before a crash are not returned.

## Behaviour

1. Jobs may arrive while one is running, or before `init` is complete. They run one after another, in order of arrival.
2. A failed job doesn't affect the next one.
3. Text that gnuplot writes to stdout or stderr goes to the worker's `console.log` / `console.warn`, prefixed `[gnuplot] `. (When gretl wants
   it, gnuplot itself redirects it to files named in its environment. That needs nothing from the worker.)
4. stdin is empty: reading it gives end of file at once. No browser prompt may appear.
5. Exit status comes from `exit()` or `main()`'s return. C `atexit` functions and stdio flushing run before the files are collected:
   check in Emscripten's documentation and generated code when the runtime calls `onExit`, and that files are still readable then.
6. Nothing of a finished job may keep its instance alive (memory is returned to the browser).
7. File contents compared by value; don't rely on modification times. Avoid needless copies of large files.
8. Bad paths (relative, or containing `..`) make the job fail; they are never "corrected".
9. Symbolic links that gnuplot might create aren't returned. Links needn't be supported in jobs.

## Style

Plain JavaScript for current browsers (Chrome and Edge 137, Firefox 153, Safari 27), one file, no dependencies, about 100–180 lines, readable,
with comments that say why. MIT header:

    SPDX-License-Identifier: MIT
    Copyright (c) 2026 The gretl-web project

`importScripts('gnuplot.js')` (same folder) defines `createGnuplot`.

## Sources to work from

- Emscripten documentation: File System API (MEMFS, WORKERFS), Module object, "Interacting with code", settings reference; and
  Emscripten's own source in the emsdk 7.0.5 installation.
- MDN: Web Workers, structured clone, `FileReaderSync`, `Blob`.
- gnuplot 6.0 manual: command line options, `set output`, `set print`.

## Not to be opened while writing

The GIMP WebAssembly port in any form: `vendor/gimp-port/`, `patches/deps/`, `github.com/wangyenshu/gimp-web`, copies in temporary
folders, built files that contain it (`app.js`, earlier `gnuplot.js`), and our files based on it (`web/gui/`). Also `docs/port-audit.md`
and the git history.
