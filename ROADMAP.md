# Roadmap

Each chunk is sized for **one session**. Work them roughly in order; `Needs` lists hard
dependencies. Status: `todo` / `doing` / `done` / `blocked` / `split`.

- **[owner]:** needs the owner (a decision, access, or testing) before or during the chunk.
- **⚑:** decision point. Stop after this chunk and report to the owner before continuing.

Rough total: about 40 sessions. Calendar time depends on how many sessions run per week
within the budget. Recalibrate after chunk E3, once real session costs are known.

**Calibration after E3 (2026-12-27).** Done: S1–S6, E1 (split into E1a/E1b), E2, E3 — 10 chunks
in 5 sessions (S1–S6 in one long owner-driven session). Observed: engine chunks fit one session
with 1–4 CI cycles; CI is fast once caches exist (libgretl compiles in ~20 s, a whole engine run
takes ~4 min; dependency rebuilds ~8–11 min). Where time went: unexpected wasm-specific
mismatches (E1 needed a split), not build time. Estimate for the rest: E4–E9 about 8 sessions
(E7 likely repeats 2–3 times); G1–G4 about 5; P block about 22 (P1–P7 and the repeated P14/P16
dominate; G4 will re-estimate them from real mismatch counts). **Remaining ≈ 35 sessions,
total ≈ 40 — the original estimate holds.** Main risk: the GUI link (G3/G4), not the engine.
*G4 re-estimate (2026-12-27):* P1–P7 became P1–P4 (docs/go-no-go.md); P block about 19 sessions.

---

## S — Setup

| ID | Chunk | Done when | Needs | Status |
|---|---|---|---|---|
| S1 [owner] | Access | GitHub repo `webgretl/gretl-web` (public, GPL-3) exists ✔. Codespace created; Claude Code installed in it and signed in; starter files committed to `dev`, with the plan in `docs/`; a minimal `.devcontainer/devcontainer.json` that installs Claude Code automatically | — | done |
| S2 | Repository skeleton | Folder layout (`scripts/ patches/ runtime/ web/ tests/ docs/ vendor/ .github/`), README, LICENSE, `vendor/VERSIONS` with pinned gretl commit, GIMP-port commit and Emscripten 7.0.5 | S1 | done |
| S3 | CI baseline | A GitHub Actions workflow installs and caches emsdk 7.0.5, compiles a hello-world C file to WebAssembly and runs it in Node | S2 | done |
| S4 | Dependency stack in CI, part 1 | glib, libffi shim, zlib, libxml2, pcre2, json-glib (with the port's patches) build in CI and are cached as an artifact | S3 | done |
| S5 | Dependency stack in CI, part 2 | cairo, pixman, freetype, harfbuzz, fribidi, fontconfig, pango, gdk-pixbuf, atk, GTK 3.24.52 build in CI and are cached | S4 | done |
| S6 | GTK smoke test | The port's `test-gtk.c` runs in headless Chrome in CI, with a screenshot saved as a CI artifact. This proves the GTK/JSPI stack works | S5 | done |

## E — Engine (libgretl, plugins, hansl)

| ID | Chunk | Done when | Needs | Status |
|---|---|---|---|---|
| E1 | Numeric libraries | LAPACK/BLAS (choice recorded in `docs/notes/lapack.md`), fftw3, gmp, mpfr build with the port's flags and are cached | S4 | split |
| E1a | Numeric libraries build | OpenBLAS 0.3.34 (C LAPACK), fftw3, gmp, mpfr build in CI job `numeric` and are cached; BLAS/fftw/gmp/mpfr smoke test passes in Node | S4 | done |
| E1b | LAPACK return types for wasm | One return-type convention across OpenBLAS's C LAPACK (`int` for LAPACK, `void` for BLAS; see `docs/notes/lapack.md`): a `--whole-archive` link of `libopenblas.a` shows no signature mismatches and the smoke test with `-DWITH_LAPACK` passes | E1a | done |
| E2 | Configure libgretl | gretl's `configure` succeeds for emscripten with `--disable-gui --disable-www --disable-openmp --without-mpi --without-odbc --without-libR`; options and any patches recorded | E1b | done |
| E3 | Compile libgretl | `libgretl` builds as a static library; any patches are in `patches/gretl/`. **Recalibrate the roadmap's session estimates here** | E2 | done |
| E4 | Plugins, static | All of gretl's plugins build and are reachable through a static `dlopen`/`dlsym` table (modelled on the port's `gwdl.c`) | E3 | done |
| E5 | gretlcli in Node | `gretlcli -b` runs an OLS script on a bundled sample dataset under Node with correct output | E4 | done |
| E6 | Test harness | A script runs gretl's own `tests/` (and `unittests/`) with native and WebAssembly gretl and diffs the output with numeric tolerance; runs in CI and writes a summary | E5 | done |
| E7 | Engine fixes, batch 1 | Failing tests reduced; causes recorded. Repeat as E7b, E7c… until the harness is clean apart from documented gaps | E6 | done |
| E8 | Web console | `web_session.c` (persistent session, adapted from `gretlcli.c`) plus a minimal page: script editor, output, file upload and download. Runs in a Web Worker, needs no JSPI | E7 | done |
| E9 ⚑ [owner] | Console release | Owner tries the console. With approval, it's deployed to GitHub Pages as the fallback product | E8 | done |

## G — GUI go/no-go

| ID | Chunk | Done when | Needs | Status |
|---|---|---|---|---|
| G1 | gtksourceview | gtksourceview (3.24 or 4.x, whichever gretl prefers with GTK 3) builds against the port's GTK | S5 | done |
| G2 | Configure and compile the GUI | gretl's `gui/` compiles against the port's GTK (compile errors fixed; link not required yet) | G1, E4 | done |
| G3 | Link and first window | gretl's GUI links with the port's runtime into one module; the page shell (adapted from the port's `web/`) shows gretl's main window in headless Chrome, with a screenshot in CI | G2, S6 | done |
| G4 ⚑ [owner] | Go/no-go report | Open a sample dataset and run OLS through the GUI if possible. Run `checksigs` over the whole link and count signature mismatches by file. Write `docs/go-no-go.md` with findings and a revised estimate. **Owner decides whether to continue** with the GTK route or stay with the console | G3 | done |

## P — GUI completion

| ID | Chunk | Done when | Needs | Status |
|---|---|---|---|---|
| P1 | Signature fixes: gretl.c | The 124 mismatched `G_CALLBACK` references in `gui/gretl.c` (menu tables, 74 handlers) fixed; `scripts/gui-callcheck.py` shows 0 mismatches there; main window test still passes | G4 | done |
| P2 | Signature fixes: other files | The 96 mismatches in the other 24 `gui/` files fixed; gui-callcheck shows 0 mismatched | P1 | done |
| P3 | Checker rules for unclear cases | gui-callcheck resolves the 454 unclear references (GretlToolItem, add_popup_item, gretl's callback structs, instance types) and lists the new mismatches | P2 | done |
| P4 | Signature fixes: from P3 | Mismatches found by P3 fixed (~120 expected); gui-callcheck: 0 mismatched, unclear only where documented | P3 | done |
| P8 | gnuplot | gnuplot with the pngcairo terminal builds against the same cairo/pango and is linked into the module as a program chosen by `argv[0]` | G3 | done |
| P8b | gnuplot as its own module | gnuplot is a separate WebAssembly module, loaded at the first plot and started by `runtime/gw-spawn.c`; no gnuplot code in gretl's module; gnuplot's licence conditions for a modified build met (patch, version identification, contact, notices); gnuplot and plot tests pass; download size and first-load time reported (added by the owner, 2026-12-30, before the P17 deployment steps) | P9, P14 || done |
| P8c | gnuplot module without the port's code | `gnuplot.js` and `gnuplot.wasm` contain none of the GIMP port's own code: our independent worker (MIT, written from `docs/notes/gnuplot-worker-spec.md` without opening the port) and the real libffi instead; the audit's line comparison shows no copied code; the port at the pinned commit is kept in `vendor/gimp-port/`; gnuplot, plot and menu tests pass (added by the owner, 2026-12-30, before the P17 deployment steps; plan: option A in `docs/port-audit.md`) | P8b | doing |
| P9 | Plots in the GUI | gretl's GUI shows plots. The async gnuplot path (`g_child_watch_add`) works, or the web build uses the synchronous path | P8 | done |
| P10 | Stubs | `foreign` (R/Python/Octave/Stata/Ox/Julia), X-13/TRAMO, LaTeX, printing and mail fail gracefully with a clear message. URLs and manuals open via `window.open`. All recorded in `docs/gaps.md` | G3 | done |
| P11 | Clipboard | Text copied in gretl (output tables, model results) reaches the system clipboard | G3 | done |
| P12 | Files and persistence | gretl's `share/` is packed as a read-only image; "Open from computer" and "My files" buttons work; user files and settings persist in IndexedDB | G3 | done |
| P12b | Browser file picker | File > Open data > User file (and gretl's other "open" dialogs) show the browser's file picker instead of GTK's file dialog; the chosen file goes back to gretl; tested whether the picker opens after the round trip through the worker, fallback described (added by the owner, 2026-12-28) | P12 | done |
| P13 | Menu test | An automated Puppeteer test opens every menu item and dialog (modelled on the port's `menus.mjs`) and reports crashes | P1–P4 | done |
| P14 | Crash fixes, batch 1 | Crashes from P13 fixed. Repeat as P14b… as needed | P13 | done |
| P14b | Menu test, part 2 | gui-menus.mjs also covers a model window's menus (OLS on data9-7 via the probe) and pressing OK in dialogs with defaults; probe `geom` fixed for first-level popup items; any crashes found fixed | P14 | done |
| P14c | Popup menus at 1024×768 | patches/gui-deps/ fix for GTK broadway leaving the monitor 0×0 when the page is exactly 1024×768 (docs/gaps.md); tests/gui-stubs.mjs (strict, 1024×768) passes again | P14b | done |
| P15 [owner] | Owner testing | Owner uses the GUI for real workflows and lists problems in `docs/feedback.md` | P14 | done |
| P16 | Feedback fixes, batch 1 | Items from P15 fixed. Repeat as needed | P15 | done |
| P17 ⚑ [owner] | Public beta | With approval: deployed to GitHub Pages; README with a user guide and known gaps; gretl patches packaged for upstream. *Prepared 2026-12-30* (README, notices, `upstream/`, P18 draft); left: the GPL code in the gnuplot module (`docs/port-audit.md`), `pages.yml` publishing the GUI, merge and deploy with approval | P16 | doing |
| P18 [owner] | Contact gretl developers | With approval: message to gretl-devel about the port, upstreaming patches, and the name. Claude drafts, the owner sends or approves | P17 | todo |
