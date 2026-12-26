# gretl in the browser: feasibility and plan

*Based on reading the gretl source (official GitHub mirror, version `2026e-git`, commit from 25 Dec 2026). No test build was run, because the Emscripten SDK download is blocked in the workspace where this analysis was done.*

---

## 1. Verdict

| Goal | Feasibility | Comment |
|---|---|---|
| gretl's **engine** (libgretl + plugins + hansl) running fully in the browser as WebAssembly | **High** | Pure C, no Fortran in the tree, every dependency already has a known WebAssembly build, and it only uses classic LAPACK routines. The glue code is small (~1–2k lines including JS). |
| **gretlcli-equivalent** web app (script editor, console, output, graphs, datasets) | **High** | You need a short replacement for gretlcli's stdin loop, plus a gnuplot WebAssembly module for graphs. |
| **Desktop-GUI parity** (menus, dialogs, model windows, data editor) as a static site | **Medium-high (revised)** | An unofficial WebAssembly port of GIMP 3.2.8 already runs a full GTK 3 GUI in a browser tab as a static site. gretl's GUI is also GTK 3, so it can be built on that port's stack. See section 10. |

**Recommendation:** build the WebAssembly engine first (about 4–6 weeks), using the GIMP port's toolchain and patched glib from day one. Then build gretl's real GTK GUI on the same stack (section 10). A gretlcli-style console is a cheap fallback for browsers without JSPI.

---

## 2. What the source tells us

**Architecture is favourable.** `cli/` and `gui/` are thin clients over `lib/src/` (libgretl, ~320k lines of C). `plugin/` (~80k lines) holds the dlopen'd modules: ARMA, GARCH, Johansen, quantreg, Stata/SPSS/SAS/Excel/ODS import, and so on. gretlcli itself is only 1,495 lines.

**Dependencies of a non-GUI build** (from `configure.ac`):

| Dependency | Status | WebAssembly route |
|---|---|---|
| glib-2.0 ≥ 2.46 | required | Builds with Emscripten using patches maintained by wasm-vips and gst.wasm. The known problem is function-pointer type mismatches; there's an upstream GNOME discussion on this. |
| libxml2 | required | Builds cleanly. |
| LAPACK/BLAS | required | gretl calls only classic routines (dgesdd, dgelsd, dgeqp3, dsyevr, dgees/zgees, zheev, …). CLAPACK (f2c) or OpenBLAS-generic works, as does reference LAPACK via the patched LLVM Flang that webR uses. Prebuilt packages may exist in emscripten-forge. |
| zlib | optional (wanted) | Emscripten port (`-sUSE_ZLIB`). |
| fftw3 | used by `gretl_cmatrix.c` | Builds with emconfigure (no SIMD). |
| gmp + mpfr | optional (`mp_ols` plugin) | Build with `--disable-assembly`. |
| json-glib | optional (JSON functions, dbnomics) | glib-based, builds once glib does. |
| libgsf | optional (some spreadsheet import) | Optional; skip in v1. |
| libcurl | optional | `--disable-www` is allowed only together with `--disable-gui`, which suits this build. |
| readline | optional | Not needed. |
| OpenMP | optional | Disable; see threading below. |
| MPI, ODBC, libR | optional | Drop (`--without-mpi --without-odbc --without-libR`). |

**Places that need glue.** These are the only spots where gretl assumes a desktop OS:

1. **Plugins through `dlopen`/`dlsym`** (`lib/src/plugins.c` → `gretl_dlopen`). Emscripten supports `dlopen` of `SIDE_MODULE`s, so this may work with no code change. Fallback: a static symbol table under `#ifdef __EMSCRIPTEN__` (~100 lines).
2. **Spawning external programs.** The call sites are in `graphing.c` (gnuplot), `gretl_utils.c` (`gretl_spawn`, `g_spawn_sync`), `gretl_foreign.c` (R/Python/Octave/Julia/Stata/Ox), `interact.c`, `estimate.c`, and `plugin/arma_x12.c` and `plugin/tramo-x12a.c` (X-13/TRAMO). The important one is gnuplot: gretl writes a script file and runs `gnuplot "<file>"`. Patch: under `__EMSCRIPTEN__`, `gretl_spawn` sends "gnuplot" commands to a gnuplot WebAssembly module (~50 lines of C, ~100 lines of JS). gretl can also emit just the plot commands (`GP_TERM_PLT`), which gives a clean interface.
3. **Interactive input.** gretlcli reads lines with blocking `fgets`/readline, which doesn't fit the browser's event loop. Glue: a small `web_session.c` derived from `gretlcli.c`. It keeps one persistent `ExecState` and `DATASET` and exports `gretl_web_exec(const char *line_or_script)`, which returns the PRN buffer (~200–300 lines). A simpler, zero-C-change alternative is to run `gretlcli -b script.inp` once per run, but the session state is lost between runs.
4. **Paths and data files.** gretl expects its `share/` tree (6.4 MB: sample data, scripts, function packages, help). Preload it into the Emscripten virtual filesystem with `file_packager` (lazy-loaded), and mount IDBFS/OPFS for the user's own files.

Good news from the source: `apidemo/` shows libgretl being embedded directly, there's no `setjmp`/`longjmp`, there are no Fortran sources, and there are no thread dependencies beyond optional OpenMP.

---

## 3. Target architecture

```
Browser (main thread)                      Web Worker
┌───────────────────────────┐   messages  ┌───────────────────────────────────────┐
│ UI: editor (hansl syntax),│ ──────────▶ │ gretl.wasm  (libgretl + plugins)      │
│ console, output, plots,   │ ◀────────── │   web_session.c  ← only new C file    │
│ dataset view, file upload │             │   gretl_spawn shim ─┐                 │
└───────────────────────────┘             │ gnuplot.wasm  ◀─────┘ (SVG/canvas)    │
                                          │ Emscripten FS: /share (preloaded),    │
                                          │   /home/user (IDBFS/OPFS persistent)  │
                                          └───────────────────────────────────────┘
```

- Run the engine in a **Web Worker** so long estimations (bootstrap, loops, MLE) don't freeze the page, and so synchronous file and network shims are allowed.
- **Fully static hosting** (e.g., GitHub Pages). No server computation, and user data never leaves the machine, which helps for teaching and confidential data.
- **Threading:** v1 is single-threaded. Later, enable pthreads/OpenMP, which needs cross-origin isolation (COOP/COEP headers for `SharedArrayBuffer`).
- **Memory:** wasm32 limits you to 4 GB, which is plenty for typical econometrics. `MEMORY64` is an option later.
- **Speed:** expect roughly 1.5–5× slower than native with an optimized BLAS. That's fine for normal teaching and research datasets, but noticeable for large Monte Carlo jobs.

---

## 4. Glue code inventory (the "as little as possible" budget)

| Component | Size (est.) | Touches gretl source? |
|---|---|---|
| Build scripts for dependencies + gretl (emconfigure flags, cross files) | 200–400 lines of shell/meson | no |
| `web_session.c` (persistent exec API, adapted from `gretlcli.c`) | 200–300 lines of C | new file |
| `gretl_spawn` → gnuplot shim | ~50 lines of C | small `#ifdef __EMSCRIPTEN__` patch in `gretl_utils.c`/`graphing.c` |
| Plugin loading (only if `SIDE_MODULE` dlopen proves impractical) | ~100 lines of C | `#ifdef` in `plugins.c` |
| Worker + FS + message protocol | 300–500 lines of JS | no |
| Minimal UI (editor, console, output, plot, upload/download) | 500–1,000 lines of JS/HTML | no |

The patches to gretl itself are a handful of `#ifdef __EMSCRIPTEN__` blocks, which could be offered upstream so the web build tracks gretl releases without a fork.

---

## 5. Phased plan

**Phase 0 — Toolchain and dependencies (1–2 weeks)**
- Set up a Docker image with emsdk, plus optionally the patched Flang from webR's flang-wasm, or pull prebuilt packages from emscripten-forge.
- Build static: zlib, libxml2, glib (with wasm-vips patches), LAPACK/BLAS, fftw3, gmp/mpfr, json-glib.
- Risk to watch: glib function-pointer casts. Fallback flag: `-sEMULATE_FUNCTION_POINTER_CASTS` (slower).

**Phase 1 — Headless engine (2–4 weeks)**
- `emconfigure ./configure --disable-gui --disable-www --disable-openmp --without-mpi --without-odbc --without-libR --disable-build-doc --disable-build-addons`, then build libgretl and plugins.
- Get gretlcli running under Node.js first (no browser), which makes debugging much easier.
- **Acceptance test:** run gretl's own `tests/` and `unittests/` suites under Node and diff the output against a native build. This is the objective "same calculations as desktop" check.
- Build the function packages (`addons/` via `gretlcli -t`) with the native build and ship the `.gfn` files.

**Phase 2 — Web gretlcli (2–3 weeks)**
- Worker + `web_session.c` + virtual FS + `share/` preload.
- Compile gnuplot 5/6 to WebAssembly with the `svg` (or `canvas`) terminal; there's prior work in gnuplot-JS and the `gnuplot-wasm` npm package. Wire up the `gretl_spawn` shim.
- UI: a hansl editor (syntax highlighting can reuse gretl's GtkSourceView language file), console with history, text output, plot pane with SVG/PNG download, and file upload/download (.gdt/.gdtb, .csv, .xlsx, .dta, …).
- The bundled sample datasets and `open` for local files work immediately.

**Phase 3 — Gaps (2–4 weeks, can run in parallel)**
- Networking: `open` from the gretl data server, `pkg install`, and dbnomics. Implement with synchronous `fetch`/XHR in the worker, replacing the curl paths in `gretl_www.c`. CORS: the gretl/SourceForge servers probably don't send CORS headers, so you need a small CORS proxy or mirrored files.
- Help: render the command and function reference from gretl's help files.
- Persistence: an IDBFS/OPFS workspace so scripts and datasets survive reloads.

**Phase 4 — GUI (see section 6)**

---

## 6. The GUI question (where "minimal glue" and "close to desktop" conflict)

| Option | Fidelity to desktop | New code | Hosting | Notes |
|---|---|---|---|---|
| **A. GTK3 Broadway** — run the real `gretl` GUI on a server with `GDK_BACKEND=broadway` | Near 100% (it *is* the desktop GUI) | ~0 for gretl; container/session orchestration | One server process per user | Fastest route to parity. Not WebAssembly: computation runs on the server, which costs money and raises data-privacy questions. Broadway is maintained but not actively developed, so expect some rough edges. |
| **B. WebAssembly engine + new web GUI** that writes hansl commands | Medium to high, depending on effort | Large (thousands of lines of JS) | Static | Natural fit for gretl: the desktop GUI already translates most dialog actions into equivalent hansl commands (that's how its command log works), so a web dialog can do the same and send the commands to the engine. All calculations stay in gretl. Realistic scope: data window, Model menu (OLS, IV, logit/probit, panel, ARMA/GARCH, VAR/VECM), model window with tests, graphs. Roughly 3–9 person-months for a solid core. |
| **C. GTK compiled to WebAssembly** | Near 100% | Mechanical fixes to gretl's GUI code + inherited library patches | Static | Proven by an unofficial GIMP port that uses the same GTK 3 (section 10). Requires JSPI, which is now in all major browser engines. |

**Suggested path (revised):** make Option C the plan of record, built on the GIMP port's stack. Keep Option A as a quick hosted demo, and Option B only as a fallback if Option C's test build fails.

---

## 7. What won't work (or needs extra effort) in a pure browser build

- **`foreign` blocks** (R, Python, Octave, Julia, Stata, Ox): there are no processes to spawn. A future option is bridging R to webR and Python to Pyodide in the same page.
- **X-13ARIMA-SEATS:** the source is Fortran, so it could be compiled with Flang-wasm as an extra module. **TRAMO/SEATS:** probably unavailable, since it's distributed as binaries.
- **MPI, ODBC, the mailer, LaTeX-to-PDF output:** drop them. Offer `.tex` download instead of PDF.
- **OpenMP parallelism:** single-threaded until cross-origin isolation is set up.
- **Desktop GUI features** (session icon view, plot editor dialogs, spreadsheet-style data editor): only through the GUI options in section 6.

---

## 8. Main risks

1. **glib on WebAssembly** (function-pointer signature traps). Mitigation: use the patches wasm-vips already maintains, and use the emulation flag if needed.
2. **Function-pointer casts inside gretl** (plugin symbols are fetched by name and cast). These must match their real signatures exactly in WebAssembly. The Phase-1 test suite will reveal any problems.
3. **Numerical differences** from a different BLAS/LAPACK or libm. Validate against the native test-suite output with a tolerance.
4. **Download size.** Rough guess: gretl.wasm + plugins + gnuplot at about 10–20 MB compressed, plus `share/` loaded lazily. Mitigate with `-O3`/`-Oz`, wasm-opt, and lazy plugin and data loading.
5. **Keeping up with upstream.** gretl releases several versions a year. Keep the patches as upstreamable `#ifdef` blocks and drive the build from CI on the gretl mirror.
6. **License:** GPL-3. A public web deployment is fine, but you must offer the corresponding source, including the glue.

---

## 9. Immediate next steps

1. Allow `storage.googleapis.com` (emsdk binaries) in the build environment, or use the official `emscripten/emsdk` Docker image.
2. Spike (2–3 days): build glib + libxml2 + CLAPACK + libgretl with `--disable-gui --disable-www`, and run `gretlcli -b` on one OLS script under Node. This one step settles most of the technical risk.
3. Ask the gretl developers (gretl-devel mailing list) whether they'd accept `__EMSCRIPTEN__` patches upstream, and whether the data and package servers could send CORS headers.

---

## 10. GUI on the unofficial GIMP WebAssembly port: feasibility

*Based on reading the port's repository (github.com/wangyenshu/gimp-web, single commit dated 23 Dec 2026) alongside gretl's `gui/` code. No build was run.*

### What the port provides

| Problem for a GTK app in the browser | The port's solution | Relevance to gretl |
|---|---|---|
| Nested main loops, `gtk_dialog_run` (gretl has 13 such call sites) | `poll()` is a JSPI import that suspends the stack; nothing else suspends | Solved unchanged |
| No display server | Modified GTK 3 Broadway backend that draws into the page directly; the page handles stacking, focus, keyboard, HiDPI and cursors | Solved; gretl's many windows become windows inside the tab |
| `dlopen` of plugins | Everything linked statically; `dlopen`/`dlsym` implemented with generated tables (`runtime/gwdl.c`); symbol prefixing avoids clashes | Directly covers gretl's `plugin/` loading |
| Child processes and pipes | glib's spawn is patched: each process is a Web Worker running the same `.wasm`, with `main()` chosen by `argv[0]`; the page relays pipes and file changes | gretl's GUI starts gnuplot with `g_spawn_async_with_pipes` / `g_spawn_sync`. Link gnuplot (cairo terminals, against the *same* cairo/pango) into the module as one more "program" |
| Function-pointer signature traps | ~11k lines of patches to glib/GTK/GObject plus tools: `checksigs.py` (runs at every link), `typescan`, `callcheck` | Reuse the tools on gretl's code |
| Files | Read-only system image loaded on demand; user files in IndexedDB; "Open from computer" and "My files" buttons | Reuse for `share/` and user datasets |
| Hosting | Static site, no special headers, deploys to GitHub Pages; GIMP is 39 MB (22 MB gzipped) | Same model |

The port's own runtime is tiny (about 530 lines of C and JS). Most of its value is in the patches to glib 2.88.1, GTK 3.24.52, pango, atk and gdk-pixbuf (~11k patch lines). gretl inherits those patches as they are.

### What gretl adds on top

| Item | Evidence from gretl's source | Estimate |
|---|---|---|
| Fix callback signature mismatches in `gui/` | 1,322 `G_CALLBACK` uses, 811 `g_signal_connect`, 82 library functions passed directly as callbacks (e.g. `gtk_widget_destroy`). In WebAssembly only the parameter *count* and int/float/pointer kinds must match, so most mismatches are omitted or extra parameters. By comparison, GIMP needed ~3,900 added lines across 309 files. | 2–4 weeks |
| gtksourceview (gretl needs 3.x or 4 for GTK 3) | Not in the port's library list; depends only on libraries the port already has | ~1 week |
| gnuplot as an in-module program with pngcairo | gretl's GUI renders plots as PNG via `set term pngcairo` and shows them in GTK windows | 1–2 weeks |
| gretl's numeric dependencies (LAPACK/BLAS, fftw, gmp/mpfr) built with the port's flags (`-fwasm-exceptions`, `-msimd128`, static) | Same as engine Phases 0–1 | covered by engine work |
| Disable or stub what can't work | R/Python/Octave/Stata/Ox/Julia via `foreign`, X-13/TRAMO, LaTeX, printing, mail, opening URLs/PDF manuals (map to `window.open`) | ~1 week |
| Web page adapted from the port's `web/app.js` | Loader, Open and My-files buttons, persistence | ~1 week |
| Automated GUI tests (the port's Puppeteer approach, e.g. clicking every menu item) plus the engine regression tests | — | 1–2 weeks |

**Total:** about 3–4 months for one experienced developer, including the engine. Writing a new web GUI to comparable parity would take considerably longer.

**Estimated size:** about 15–25 MB gzipped, a rough guess. gretl drops GIMP's heaviest parts (GEGL, babl, exiv2 and most image codecs) but adds LAPACK, gtksourceview, gnuplot and its data files.

### Risks and open questions

1. **Single, unofficial upstream.** The port has one author and one commit, so plan to fork and maintain it. Mitigating factor: GTK 3 is in maintenance mode, so the pinned GTK patches won't rot quickly.
2. **Child-exit notification.** gretl uses `g_child_watch_add` for asynchronous gnuplot runs. I didn't find explicit child-watch support in the port's glib patch. If it's missing, it's a small runtime addition, or the web build can use the synchronous path.
3. **Clipboard.** The port states that text copied in the app doesn't reach the system clipboard. gretl users often copy tables into Word or Excel, so the async Clipboard API needs wiring in. This is probably modest work, but it's important.
4. **Desktop feel inside a tab.** gretl is a multi-window app (GIMP defaults to a single window). Windows will float inside the tab, and some browser shortcuts (Ctrl+W/T/N) can't be captured.
5. **Single-threaded,** like the rest of the plan.
6. **Browser support:** JSPI is required (Chrome/Edge 137+, Firefox 153+, Safari 27). Keep the engine-only console as a fallback.
7. **Licensing:** the port's own files are GPL-3.0-or-later and the libraries LGPL, which is compatible with gretl's GPL-3. Publish the corresponding source.

### Revised roadmap

1. **Week 1:** reproduce the GIMP port build and its standalone GTK test (`test-gtk.c`). This needs about 5 GB of disk and network access to the Emscripten download host.
2. **Weeks 2–6:** headless gretl engine on the port's toolchain and glib, validated with gretl's test suites under Node.
3. **Weeks 7–8 (go/no-go test):** build gretl's GUI against the port's GTK, with gtksourceview and plugins in the static `dlopen` table. Get the main window, open a sample dataset and run OLS. Count the signature errors from `checksigs.py`.
4. **Weeks 9–14:** fix signatures, add gnuplot, stubs, clipboard, the page shell and persistence. Then GUI tests, fixes and a public beta.
