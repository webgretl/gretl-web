# Audit of what we use from the GIMP WebAssembly port

Made 2026-12-30 from the port's sources at the pinned commit, its full git history, GitHub's public data, and the modules
built by runs 52653606205 (GUI, gnuplot) and 52653606207 (console). A reading of the sources, not legal advice.

**Update, P8c (2026-12-30):** option A below is done. The gnuplot program no longer contains the port's own code, and
`vendor/gimp-port/` holds an unchanged copy of the port. What was done and checked: "The replacement (P8c)". The rest of this
document describes the state before, and still holds for the console and `app.wasm`.

## Summary

1. **The port has a licence: GPL-3.0-or-later.** The "License" section of its `README.md` says so, and has since the first
   commit. Our notices and log of 2026-12-30 said there was no licence statement. **That was wrong** and is corrected.
2. **gretl's own modules are fine.** GPL-3.0-or-later code can be combined with gretl (GPL-3.0-or-later). No permission from the
   port's author is needed for the console or for `app.wasm`, only the GPL's normal conditions: notices and source.
3. **`gnuplot.wasm` was the problem** (solved in P8c). The gnuplot program contains GPL code from the port, about 450 code lines, next to
   gnuplot code whose licence restricts modified versions in a way the GPL doesn't. P8b took gretl's code out of the
   gnuplot program, not the port's.
4. **Only that part needs replacing:** an estimated 200–300 lines of our own, or a permission from the port's author.
   Replacing everything original we use would take about 1,900–2,600 lines and isn't needed for licensing.

## The repository

| | |
|---|---|
| URL | <https://github.com/wangyenshu/gimp-web> (site: <https://wangyenshu.github.io/gimp-web/>) |
| Created | 2026-12-23; not a fork; no releases, no issues |
| Contributors | One: `wangyenshu`, 5 commits. `github-actions[bot]` made one commit on `gh-pages` (the built site) |
| Pinned commit | `0151f7377d78adee8938ee0e73a05f69e2531c21`, still the newest on `main` |

| Commit | Date | Content |
|---|---|---|
| 5346f8b | 2026-12-24 07:16 +0800 | first commit (everything) |
| 7e8c759, e1f7348 | 2026-12-23 18:18, 18:19 -0500 | `README.md` rewritten |
| 90570e8 | 2026-12-23 18:55 -0500 | `packages.txt` |
| 0151f73 | 2026-12-23 18:56 -0500 | `build-libs.sh` |

The code arrived in one commit, so the history says nothing about how or from what it was written. `vendor/VERSIONS` calls the
pinned commit "the port's single commit"; it is the fifth.

### Where a licence is mentioned

| Place | What it says |
|---|---|
| `README.md`, "License" (lines 213–225) | GIMP and `gimp.wasm`: GPL-3.0-or-later. Each patch has the licence of the file it modifies. `shims/qoi.h`: MIT. **"All other files in this directory are licensed under GPL-3.0-or-later."** Whoever distributes the built site must provide the corresponding source |
| `README.md` in the first commit | The same terms, under the heading "Licences" |
| `patches/gtk-3.24.52.patch` | The rewritten `gdkbroadway-server.c`: LGPL 2.1 or later |
| `patches/glib-2.88.1.patch` | The new file `gcallbacks-private.h`: LGPL-2.1-or-later |
| `shims/qoi.h` | MIT, © 2021 Dominic Szablewski |
| `web/index.html` | "free software under the GPL" (about GIMP) |
| LICENSE or COPYING file | None |
| GitHub metadata | No licence detected (GitHub looks for a licence file) |
| Headers in the port's own files | None: no copyright line or licence in `runtime/`, `web/*.js`, `tools/`, `shims/ffi/` or the scripts |

The statement is clear. Its weak points: no copyright line names the holder, and it is only in the README.

## What we use

"Code" counts lines without blanks and comment lines. The port writes long, dense lines.

### Original code that ends up in what we publish (GPL-3.0-or-later)

| File | Bytes | Lines | Code | What it does | Console | `app` (GUI) | `gnuplot` |
|---|---:|---:|---:|---|:-:|:-:|:-:|
| `runtime/gw-pre.js` | 13645 | 332 | 312 | Worker side of a "process": messages, `poll()`, pipes, display events, file system copies, start and exit | – | yes | **yes** |
| `runtime/library_gw.js` | 4152 | 79 | 68 | The functions wasm imports from JavaScript | 3 of them | yes | **3 of them** |
| `runtime/gwrt.c` | 540 | 9 | 7 | `gw_poll()`, the CPU count | – | yes | **`gw_poll()`** |
| `runtime/gwrt.h` | 483 | 16 | 12 | Prototypes for pipes and spawning | – | our `gw-spawn.c` includes it | – |
| `runtime/gwdl.c` | 1095 | 26 | 24 | `dlopen()` for plugins linked into the program | yes | yes | – |
| `shims/ffi/ffi.c`, `ffi.h` | 5548 | 103 | 92 | Small replacement for libffi, used by GLib's GObject | yes | yes | **yes** |
| `shims/resolv_stub.c` | 268 | 4 | 4 | DNS functions that always fail | can't tell (no names) | yes | – |
| `web/gw-display.js` | 24503 | 454 | 430 | The page: windows, mouse, keyboard, processes, files | – | yes (page) | – (runs in the page, talks to it) |
| **Total** | **50234** | **1023** | **949** | | | | |

- From `library_gw.js`, the console uses `gw_ffi_caller` and the replacements for the `poll` and `fd_sync` calls; gnuplot uses
  `gw_ffi_caller`, the `poll` replacement and `gw_js_poll`, which `gw_poll()` calls.
- How it was checked: function names and imports in `app.wasm` and `gnuplot.wasm`, text in the `.js` files. The console's module
  has no names, so its entries come from its link command, its one `gw_` import and `gwdl.c`'s error text.
- `ffi.c` is in the console and in gnuplot because GObject refers to it, whether or not a call ever reaches it.

**Our files based on the port's:** `web/gui/page.js` (62 of its 215 longer code lines are also in the port's `web/app.js`) and
`web/gui/index.html` (23 of 46). `scripts/gui-callcheck.py` shares 10 of 276 with `tools/typescan/signals.py`. These are GPL
derivatives, which is fine for them. The other scripts and tests compared share nothing beyond a one-line build setup.

### Original code used only to build or test

| File | Bytes | Code | What it does | Used for |
|---|---:|---:|---|---|
| `env.sh`, `link.sh` | 4354 | 70 | Compiler and linker settings, build helpers | all; `link.sh` GUI and gnuplot |
| `build-libs.sh` | 9744 | 54 | One build recipe per library (we use the 24 in `DEPS1_LIBS` and `DEPS2_LIBS`) | all |
| `bin/gw-emcc`, `bin/gw-em++` | 2050 | 14 each | Compiler wrappers (identical files) | all |
| `tools/wasmsym.py` | 5914 | 118 | Renames symbols in wasm object files | plugins, all |
| `tools/checksigs.py` | 5008 | 100 | Finds functions with two different types before linking | GUI, gnuplot |
| `tools/mkmodules.py` | 1561 | 23 | Writes the plugin table for `gwdl.c` | console, GUI |
| `tools/mksymtab.py` | 828 | 12 | Writes the table of GTK type functions | GUI |
| `tools/mkimage.py` | 1192 | 26 | Packs `root.img` | GUI |
| `tools/typescan/funcs.cpp` | 11130 | 104 | Lists callback types for our signature check | GUI check |
| `tests/driver.mjs` | 2533 | 19 | Starts Chrome for the tests | GUI tests |
| `build-test.sh`, `test-gtk.c`, `test.html` | 3741 | 32 | The GTK smoke test | S6 test |
| `shims/gw-sse.h` | 614 | 13 | Names for vector types, included when a library asks for SSE | as needed |
| `packages.txt`, `sources.txt`, `sources.sha256` | 6181 | 77 | Lists: packages, URLs, checksums | all |

These tools aren't distributed on our site. `mkmodules.py`, `mksymtab.py` and `mkimage.py` do write small tables, with a few lines
of the port's own C declarations, into the console, `app.wasm` or `root.img`.
`shims/qoi.h` (MIT) is copied into the build folder, but nothing we build uses it.

### Patches to other projects

The port puts each patch under the licence of the file it modifies. We keep unchanged copies in `patches/deps/`.

| Patch | Bytes | Files | Changed lines | Project and its licence | Console | `app` | `gnuplot` |
|---|---:|---:|---|---|:-:|:-:|:-:|
| `glib-2.88.1` | 80656 | 50 | +765 −162 | GLib, LGPL-2.1-or-later | yes | yes | yes |
| `gtk-3.24.52` | 297016 | 144 | +2472 −1294 | GTK, LGPL-2.0-or-later | – | yes | – |
| `pango-1.57.1` | 5112 | 7 | +53 −6 | Pango, LGPL-2.0-or-later | – | yes | yes |
| `atk-2.38.0` | 13767 | 13 | +58 −32 | ATK, LGPL-2.0-or-later | – | yes | – |
| `gdk-pixbuf-2.42.12` | 3152 | 4 | +26 −5 | GdkPixbuf, LGPL-2.1-or-later | – | yes | – |

Not used: the patches for GIMP, GEGL, babl, librsvg, libmypaint and Exiv2, and `rootfs/`, `assets/`, `shims/appstream/`,
`runtime/gwnogl.c`, `web/index.html` and `web/app.js` (except as the basis of our page), and the GIMP build and test scripts.

Most patch lines give callbacks their exact type. The largest new part is GTK's Broadway backend: `gdkbroadway-server.c`
(+325 −702), other files in `gdk/broadway/`, and the new `gdkweb.h`. The LGPL patches are no obstacle in any of the
three programs, gnuplot included, as long as we publish them, which we do.

## Where the code comes from

The original files name no source. I compared their longer code lines with the likely candidates:

| Port file | Compared with | Lines in common |
|---|---|---|
| `patches/glib-2.88.1.patch` | wasm-vips's GLib patches (Kleis Auke Wolthuizen), for 2.88.1, 2.88.0 and 2.87.2 | 1 of 357, a compiler test any such port needs |
| `shims/ffi/ffi.c` | libffi 3.4.6 `src/wasm32/ffi.c`; current libffi `src/wasm/ffi.c` | 1 of 40, the declaration of `ffi_call()` |
| `shims/ffi/ffi.h` | libffi 3.4.6 `include/ffi.h.in` | 9 of 28, names of libffi's public interface |
| `runtime/library_gw.js` | libffi `src/wasm32/ffi.c` | 0 of 61 |
| `web/gw-display.js` | GTK's `broadway.js`; noVNC's key table | 0 of 305 for both |
| `runtime/gw-pre.js` | GTK's `broadway.js` | 0 of 187 |

- **GTK backend:** the README and the patch say it is derived from GTK's Broadway backend, so it is a changed version of LGPL code.
- **Interfaces taken over, not code:** libffi's public names, epoxy's function names, musl's `__dl_seterr()`, GCC's vector types.
- **Limits:** this finds copied text, not code that was rewritten or translated, and only in the places I looked.

## The gnuplot module

`gnuplot.js` and `gnuplot.wasm` are one program. From the port they contain `gw-pre.js` (all of it), parts of `library_gw.js`, `gw_poll()` and
`ffi.c`/`ffi.h`, all GPL-3.0-or-later, plus the LGPL patches to GLib and Pango. gnuplot's licence allows changed source only as a patch
to the release and asks for a contact address. The GPL doesn't let a combined program carry extra restrictions like these.
So the P8b goal, a gnuplot program without GPL code, isn't met yet. Three ways out:

| Option | Needs | Assessment |
|---|---|---|
| **A. Replace those parts, in the gnuplot module only** | 200–300 lines of ours under a permissive licence (owner's decision), one or two chunks | Recommended: depends on nobody else |
| B. Ask the port's author to allow these four files under a permissive licence too | A message (owner's go-ahead), an answer | Little work, but may get no answer |
| C. Publish without plots | A switch in the page | Fallback only |

What option A needs:

| Part | Our replacement | Lines |
|---|---|---:|
| `gw-pre.js` | A small worker for one job: receive arguments, input files and fonts, run gnuplot, return the output files and exit status. No display, pipes, `poll()` or shared file system | 100–150 |
| Page side | Collect gretl's files for the job, start the worker, write the results back, tell gretl | 60–100 |
| `library_gw.js` | Nothing: Emscripten's own `poll` should do, since gnuplot here never waits for input | 0 |
| `gwrt.c` | Nothing: the patched GLib has its own fallback `gw_poll()` | 0 |
| `ffi.c`, `ffi.h` | The real libffi (MIT), which supports Emscripten. GLib must be compiled a second time, for gnuplot, against its header | 20–40, build script |
| Tests | Extend `gui-gnuplot.mjs` | 20 |

The parts marked "nothing" are read from the sources, not tried. gnuplot must also be linked without `link.sh`'s settings.

## The replacement (P8c)

| Was | Is now | Licence |
|---|---|---|
| `gw-pre.js` | `web/gnuplot/gnuplot-worker.js`: runs one gnuplot job at a time and returns the files it wrote | MIT |
| `library_gw.js`, `gwrt.c` | Nothing. Emscripten's own `poll`; the patched GLib's fallback for `gw_poll()` (LGPL) | – |
| `ffi.c`, `ffi.h` | libffi 3.8.3, unchanged, and GObject compiled against it (`scripts/build-gui-deps.sh`) | MIT; LGPL-2.1-or-later |
| `link.sh`'s link settings | A plain `emcc` command in `scripts/gui-link.sh` | – |

The page's side is in `web/gui/page.js`, which stays GPL like the rest of the page. It and the worker exchange only messages:
the command line, files, and the answer.

**How independence was kept**
1. The session that knew the port's code wrote only a specification, `docs/notes/gnuplot-worker-spec.md`: what goes in, what comes
   out, what must hold. It names the documentation to use and the files not to open.
2. A separate agent, which started without this project's conversation, wrote the worker and its test from the specification and
   Emscripten's own sources. It reports that it opened none of the excluded files. It did see `CLAUDE.md` (compiler flags,
   conventions), some commit titles and file names.
3. The line comparison used above, on the result: worker 0 of 89 longer lines, its test 0 of 174, the test program 0 of 67 in
   common with `gw-pre.js`, `library_gw.js`, `gwrt.c`, `gw-display.js`, `app.js`, `ffi.c` and `driver.mjs`.
4. The build fails if names from the port's runtime or its libffi replacement appear in the gnuplot program.

**Limits.** The specification was written by a session that had read the port, and the agent is the same kind of AI model as the
one that did. The comparison finds copied text, not borrowed ideas. The design is a different one: single jobs with copies of the files,
instead of processes with a shared display, pipes and file system.

## Replacing everything original

For comparison only: gretl's own modules don't need this. Estimates are lines of code of our own, in a less dense style.

| Part | Port | Ours, estimate | How a replacement would have to differ |
|---|---:|---:|---|
| Window system (`Display` in `gw-display.js`) | ~330 | 500–700 | **Design anew.** Own window model, stacking and focus rules, input handling and scroll logic, from GDK's documentation and the browser standards |
| Processes and files, page side (`Kernel`) | ~100 | 150–200 | **Design anew.** For example one file service instead of a copy of every file in every process; own message format |
| Worker side (`gw-pre.js`) | 312 | 400–500 | **Design anew**, together with the previous row. Own way to suspend and wake, own file tracking |
| JavaScript imports (`library_gw.js`, without ffi) | ~40 | 80–100 | Function names are set by `gdkweb.h` (LGPL); bodies follow from our own design |
| `ffi.c`, `ffi.h`, `gw_ffi_caller` | ~120 | 100–150, or libffi | Console and gnuplot: use libffi. GUI: libffi calls through JavaScript, which would stop GTK from suspending inside such a call. **Design anew**, for example prepared C callers for the signatures GTK uses |
| `gwdl.c`, `mkmodules.py`, `mksymtab.py` | 59 | 80–110 | `dlopen()`'s behaviour is fixed by the standard. Differ in the table: for example one generated lookup function instead of the port's structures |
| `gwrt.c`, `gwrt.h`, `resolv_stub.c` | 23 | 15–25 | So small and dictated by their interfaces that there is little to design. Write from the standard's description |
| `wasmsym.py`, `checksigs.py` | 218 | 220–260 | Written from the WebAssembly object format documents; or avoid renaming by compiling each plugin with its own prefix |
| `mkimage.py` and the image format | 26 | 20–40 | **Own format**, or a standard one such as tar or zip |
| `env.sh`, `link.sh`, wrappers, our 24 recipes | ~110 | 120–150 | Flags are facts and may be the same; own structure, from each library's build documentation |
| `funcs.cpp`, `driver.mjs`, GTK smoke test | 155 | 150–200 | Own tests; `funcs.cpp` from clang's documentation |
| Our `page.js` and `index.html`, shared parts | ~85 | 100–150 | **Rewrite** loader, storage, file list and hand-over, with an own layout |
| **Total** | **~1,580** | **about 1,900–2,600** | |

The LGPL patches are left out. They are changed versions of GTK, GLib and so on, stay under the LGPL, and needn't be replaced.

**"Not copied" needs care here.** Sessions of this project have read the port's code, this audit included. For a replacement that is
clearly independent: write down what the part must do (from GDK, POSIX, gnuplot and browser documentation, not from the port's
code), have it written in a new session that doesn't open the port's files, then run this audit's line comparison on the
result. Copying the port's structure with other names would still be a derived work.

## What this means for publishing

- **Conditions of the GPL.** The site needs the licence text, the notices and the corresponding source, including the port's parts. The
  live console has no link to any of these yet (recorded under P17).
- **Source that can disappear.** Our builds fetch the port from a one-person repository. If it is deleted, we can neither build nor
  provide the source. The GPL allows us to keep a copy: put the port at the pinned commit, with its README, in our repository or in a
  release. That is worth doing before the GUI is published. *Done in P8c: `vendor/gimp-port/`, and the builds use that copy.*
