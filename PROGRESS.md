
# Progress log

Newest entry at the bottom. Each session adds one entry using the template, and a future
session should be able to continue from the last entry alone. Keep entries short and
concrete: file names, commands, error messages, commit hashes.

## Template

```
### YYYY-MM-DD — <chunk ID>: <chunk name> — <done | stopped | blocked>
- Done: what was achieved (with commit hash)
- State: what works now, what doesn't
- Next step: the exact first action for the next session
- Blockers / owner needed: (or "none")
- Found, not fixed: problems noticed outside this chunk (or "none")
- Notes: facts the next session must not have to rediscover (flags, workarounds, dead ends)
```

## Entries

### 2026-12-26 — Planning (before S1) — done
- Done: feasibility study and plan (`docs/gretl-web-plan.md`). Engine: gretl 2026e-git is pure C;
  libgretl needs glib, libxml2, LAPACK/BLAS, optionally zlib, fftw3, gmp/mpfr, json-glib.
  `--disable-www` is allowed only together with `--disable-gui`. GUI route: build gretl's GTK 3
  GUI on the unofficial GIMP WebAssembly port (github.com/wangyenshu/gimp-web, commit of
  2026-12-23), which provides JSPI-based `poll()`, a modified Broadway backend, static `dlopen`,
  processes as Web Workers, and function-signature checking tools.
- State: nothing built yet. The Emscripten SDK download (storage.googleapis.com) was blocked
  in the planning workspace.
- Next step: finish S1 (owner creates a Codespace and installs Claude Code in it), then S2.
  GitHub integration for cloud Claude isn't enabled at OSU, and the owner's Mac is
  university-managed (no installs), so sessions run in Claude Code inside a GitHub Codespace,
  with heavy builds in GitHub Actions (Ubuntu).
- Blockers / owner needed: S1.
- Found, not fixed: none.
- Notes:
  - gretl calls only classic LAPACK routines (dgesdd, dgelsd, dgeqp3, dsyevr, zgees, zheev, …), so CLAPACK, OpenBLAS-generic or reference LAPACK via flang-wasm would all do.
  - Plugins are loaded via `gretl_dlopen` in `lib/src/plugins.c`.
  - gnuplot is launched via `gretl_spawn` (`lib/src/gretl_utils.c`, `lib/src/graphing.c`) and, in the GUI, `g_spawn_async_with_pipes` + `g_child_watch_add` (`gui/gpt_control.c`). The GUI renders plots with `set term pngcairo`.
  - GUI facts: 68 files, about 129k lines; 1,322 `G_CALLBACK`, 811 `g_signal_connect`, 82 library functions passed directly as callbacks, 13 `gtk_dialog_run`/nested loops, no threads.
  - The GIMP port's patches: glib about 2.4k lines, GTK about 8.5k, plus pango, atk and gdk-pixbuf. Its runtime is about 530 lines. GIMP itself needed about 3,900 added lines across 309 files.
  - Budget calibration: the planning conversation used about 3% of the weekly allowance.

### 2026-12-26 — S1: Access — done
- Done: Codespace running with Claude Code; starter files (`CLAUDE.md`, `ROADMAP.md`, `PROGRESS.md`)
  committed; plan moved to `docs/gretl-web-plan.md`; `.devcontainer/devcontainer.json` added
  (Ubuntu base image + features: node, github-cli, `ghcr.io/anthropics/devcontainer-features/claude-code:1`);
  branch `dev` created and pushed.
- State: devcontainer not yet exercised by a fresh Codespace rebuild (current Codespace predates it).
- Next step: S2 — create the folder layout and `vendor/VERSIONS` (pin gretl commit, GIMP-port commit, emsdk 7.0.5).
- Blockers / owner needed: none.
- Found, not fixed: none.
- Notes: Claude Code's sandbox creates placeholder files (`.bashrc`, `.mcp.json`, `.vscode`, `.claude/`, …)
  in the repo root while commands run; never `git add -A` — stage files by name.
  Consider a `.gitignore` for these in S2.

### 2026-12-26 — S2: Repository skeleton — done
- Done: folders `scripts/ patches/{gretl,deps}/ runtime/ web/ tests/ docs/notes/ vendor/ .github/workflows/`
  (each with a short README or `.gitkeep`), new `README.md`, `.gitignore`, `vendor/VERSIONS`.
  Run in the same session as S1 at the owner's explicit request (exception to one-chunk rule).
- State: no build code yet. `vendor/VERSIONS` is shell-sourceable (`. vendor/VERSIONS`):
  gretl `1d4772a1b731…` (github.com/gretl-project/gretl, 2026-12-25), GIMP port `0151f7377d78…`
  (2026-12-23), `EMSDK_VERSION=7.0.5`.
- Next step: S3 — `.github/workflows/` job that installs+caches emsdk 7.0.5, compiles hello-world C, runs it in Node.
- Blockers / owner needed: decide whether to bump gretl to `2118d7af7b70…` (2026-12-26,
  "apply patch for bug #350 Wrong critical values") — pin changes need the owner's go-ahead.
- Found, not fixed: none.
- Notes: git.code.sf.net (SourceForge) is not reachable from the Codespace sandbox; use the GitHub
  mirror `gretl-project/gretl`. `gh api` needs `api.github.com` allowed. Placeholder files are now in
  `.gitignore`. Library versions go into `vendor/VERSIONS` as S4/S5/E1 add them.

### 2026-12-26 — S3: CI baseline — done
- Done: `.github/workflows/ci-baseline.yml`, `tests/hello/hello.c`, `scripts/emcc-flags.sh` (commit a0ab97b).
  Run 52008692403 succeeded on first try: emcc 7.0.5 (8a47696), Node v24.24.0 (emsdk's),
  output `hello from gretl-web: simd=42 longjmp=42`. Third chunk in one session, at the owner's explicit request.
- State: workflow runs on push to `dev`/`main` when its own files, `vendor/VERSIONS`, `scripts/emcc-flags.sh`
  or `tests/hello/**` change. emsdk cached at `~/emsdk`, key `emsdk-Linux-<EMSDK_VERSION>` (saved; a cache
  *hit* is not yet observed — check it on the next run).
- Next step: S4 — dependency stack part 1 (glib, libffi shim, zlib, libxml2, pcre2, json-glib) with the port's
  patches; reuse the emsdk install/cache steps from `ci-baseline.yml`, source `scripts/emcc-flags.sh`.
- Blockers / owner needed: gretl pin bump to `2118d7a` still undecided (see S2 entry).
- Found, not fixed: none.
- Notes:
  - Codespace `gh` token can't `gh run rerun` ("Resource not accessible by integration"); `workflow_dispatch`
    only works once the workflow is on `main`. Until then, trigger CI by pushing to `dev`.
  - Reading logs: `XDG_CACHE_HOME=$TMPDIR/cache gh run view <id> --log > $TMPDIR/run.log` (gh's cache dir is
    read-only in the sandbox; needs `results-receiver.actions.githubusercontent.com` allowed), then grep.
  - Current action versions: `actions/checkout@v7`, `actions/cache@v6`.
  - Flags in `scripts/emcc-flags.sh`: `-fwasm-exceptions -sSUPPORT_LONGJMP=wasm -msimd128 -Werror=incompatible-function-pointer-types`.

### 2026-12-26 — S2 follow-up: gretl pin bump — done
- Done: owner approved bumping `GRETL_COMMIT` in `vendor/VERSIONS` from `1d4772a` to `2118d7a`
  (2026-12-26, "apply Mikhail Nezhinsky's patch (bug #350 Wrong critical values)").
- State: nothing builds gretl yet, so no other changes needed. This push re-runs `ci-baseline`
  (it watches `vendor/VERSIONS`); that run passed with an emsdk cache hit (key `emsdk-Linux-7.0.5`).
- Next step: S4 (unchanged).
- Blockers / owner needed: none.
- Found, not fixed: none.
- Notes: the plan's analysis was done on `1d4772a`; `2118d7a` is 1 commit ahead and changes only
  `plugin/stats_tables.c`. CLAUDE.md now allows gretl pin bumps without asking until E3 is done.

### 2026-12-26 — S4: Dependency stack in CI, part 1 — done
- Done: `.github/workflows/deps-1.yml`, `scripts/deps.sh`, `patches/deps/glib-2.88.1.patch` (unchanged
  from the port), lib pins in `vendor/VERSIONS` (commits f867cf1, 0a58548). Run 52009777972 passed in ~4 min:
  resolv 0s, ffi 1s, zlib 10s, xml2 15s, pcre2 18s, glib 105s, jsonglib 5s. Fourth chunk this session,
  at the owner's explicit request.
- State: artifact `deps1-prefix` (deps1-prefix.tar.gz, 5.3 MB, 30-day retention) holds `prefix/` with
  libglib/gobject/gio/gmodule/gthread/girepository-2.0.a, libjson-glib-1.0.a, libxml2.a, libpcre2-8.a,
  libpcre2-posix.a, libz.a, libffi.a (port shim), libresolv.a (port stub), headers and .pc files.
  Also saved as actions cache key `deps1-<hash of VERSIONS, deps.sh, patches/deps, workflow>`; a cache
  hit skips everything except the summary/upload (not yet observed).
- Next step: S5 — add `DEPS2_TARBALLS`/`DEPS2_LIBS` to `vendor/VERSIONS` (port names: bzip2? expat fribidi
  freetype png fontconfig harfbuzz pixman cairo pango pixbuf atk epoxy gtk — check build-libs.sh deps),
  copy the port's pango/gdk-pixbuf/atk/gtk patches into `patches/deps/`, add a deps-2 workflow that
  restores the deps-1 prefix first and runs `scripts/deps.sh DEPS2_TARBALLS DEPS2_LIBS`.
- Blockers / owner needed: none.
- Found, not fixed: the GIMP port's repo stores all scripts with mode 644 (worked around with chmod in deps.sh).
- Notes:
  - Approach: `scripts/deps.sh` reuses the port's own `env.sh`, `bin/gw-emcc` wrappers and `build-libs.sh`
    from a checkout at `$GW/port` (`GW=gw/` in the workspace); it takes URLs/sha256 from the port's
    `sources.txt`/`sources.sha256` and refuses to run if a `patches/deps/*.patch` differs from the port's.
  - CI tools: the port's `packages.txt` via apt, `meson>=1.6.1` via pip, `node@25.9.0` via npm into
    `gw/node25` (Meson exe_wrapper in the port's cross file). `ubuntu-24.04` runner.
  - Build logs per library are in `$GW/build/<lib>.log`; on failure build-libs.sh prints errors + tail 15.
  - Downloading artifacts from the Codespace needs `productionresultssa30.blob.core.windows.net` allowed.

### 2026-12-26 — S5: Dependency stack in CI, part 2 — stopped (CI result pending)
- Done: merged the deps workflows into `.github/workflows/deps.yml` (jobs `deps1` → `deps2`; deps2 starts
  from the `deps1-prefix` artifact); shared setup moved to `scripts/ci-setup.sh` (emsdk if not cached,
  port checkout, apt/pip/npm tools); `DEPS2_TARBALLS`/`DEPS2_LIBS` in `vendor/VERSIONS`; port patches for
  pango, gdk-pixbuf, atk, gtk copied unchanged into `patches/deps/` (commits 06527b7, e346bcd).
  Fifth chunk this session, at the owner's explicit request; stopped on the owner's instruction
  without waiting for CI.
- State: run **52010907484** (commit e346bcd) was in progress (deps1 running) when the session ended.
  The first run, 52010816165, never started: `hashFiles()` in workflow-level `env:` is not allowed
  (fixed by putting it directly in the cache `key:`s; 1 of 3 fix attempts used).
- Next step: check run 52010907484:
  `gh api repos/webgretl/gretl-web/actions/runs/52010907484/jobs --jq '.jobs[]|.name+": "+.conclusion'`,
  then on failure `XDG_CACHE_HOME=$TMPDIR/cache gh run view 52010907484 --log-failed > $TMPDIR/f.log`
  and grep for `FAIL |error:|undefined symbol` (build-libs.sh prints errors + tail 15 of the failing lib).
  If both jobs pass: download `deps2-prefix`, confirm libgtk-3.a, libgdk-3.a, libpango-1.0.a, libcairo.a,
  libgdk_pixbuf-2.0.a, libatk-1.0.a are present, then mark S5 done.
- Blockers / owner needed: none.
- Found, not fixed: none.
- Notes:
  - DEPS2_LIBS order (port names): png jpeg xz tiff expat fribidi freetype fontconfig harfbuzz pixman cairo
    pango pixbuf atk epoxy gtk. jpeg/xz/tiff are only there because the port builds them before gdk-pixbuf;
    they could be dropped later if gretl doesn't need them.
  - libpng and libepoxy tarballs are named `v1.6.58.tar.gz` and `1.5.10.tar.gz` in the port's lists.
  - deps1 cache key now includes `scripts/ci-setup.sh` and `deps.yml`, so this run rebuilds part 1 (~4 min).

### 2026-12-26 — S5: Dependency stack in CI, part 2 — done
- Done: run 52010907484 (commit e346bcd) passed: deps1 3.5 min, deps2 ~7.5 min. Build times (s): png 4,
  jpeg 16, xz 64, tiff 32, expat 20, fribidi 6, freetype 7, fontconfig 21, harfbuzz 63, pixman 12,
  cairo 30, pango 10, pixbuf 9, atk 6, epoxy 6, gtk 88. No fixes needed beyond the workflow-file one.
- State: artifact `deps2-prefix` (26.9 MB, 30 days) holds the full prefix (parts 1+2): libgtk-3.a,
  libgdk-3.a, libgailutil-3.a, libpango-1.0/pangocairo/pangoft2, libcairo(+gobject, script-interpreter),
  libgdk_pixbuf-2.0.a, libatk-1.0.a, libharfbuzz(+subset), libfreetype, libfontconfig, libfribidi,
  libpixman-1, libepoxy, libpng16, libjpeg, libtiff, liblzma, libexpat, plus all of part 1.
  Prefix caches `deps1-<hash>`/`deps2-<hash>` saved (hits not yet observed).
- Next step: S6 — GTK smoke test: build the port's `test-gtk.c` against `deps2-prefix` (see the port's
  `build-test.sh`, `test.html`, `link.sh`, runtime/), run it in headless Chrome in CI (port uses
  puppeteer-core@26.3.0 + node 25.9.0), save a screenshot as an artifact.
- Blockers / owner needed: none.
- Found, not fixed: none.
- Notes:
  - Artifact downloads go to a varying host (`productionresultssa<N>.blob.core.windows.net`); to list a
    prefix's libraries, grep the deps2 "Summary" step in the run log instead of downloading.

### 2026-12-26 — S6: GTK smoke test — stopped (CI result pending)
- Done (commit 1c1de39): third job `gtk-smoke` in `.github/workflows/deps.yml` (needs deps2; restores the
  `deps2-prefix` artifact, runs `scripts/ci-setup.sh`, then `scripts/gtk-smoke.sh`). `scripts/gtk-smoke.sh`
  runs the port's own `build-test.sh` (test-gtk.c + its runtime, `link.sh`, checksigs, mkimage) into
  `$GW/t/web`, then `tests/gtk-smoke.mjs`, which uses the port's `tests/driver.mjs` (puppeteer-core →
  `/usr/bin/google-chrome`) to open `test.html`, wait ≤60 s for a visible "GTK on wasm" window, screenshot,
  and try clicking "Click me" (looks for `clicked 1` in the console; not required to pass). Fails on
  page/worker errors (`!!`/`W!`). Artifact `gtk-smoke`: `gw/t/*.png`, `gw/t/gtk-smoke.log`,
  `gw/build-test.log` (uploaded even on failure).
  Also: bzip2 added at the front of `DEPS2_*` (build-test.sh links `-lbz2`); `PUPPETEER_CORE_VERSION=26.3.0`
  in `vendor/VERSIONS`, installed by ci-setup.sh. These changed the cache keys, so this run rebuilds
  deps1 and deps2 (~11 min) before the smoke test. Seventh chunk this session, at the owner's request.
- State: run **52012689417** (commit 1c1de39): deps1 passed; deps2 still running at 21:50 UTC when the
  session stopped (10-minute CI wait rule). gtk-smoke not yet run.
- Next step: check run 52012689417:
  `gh api repos/webgretl/gretl-web/actions/runs/52012689417/jobs --jq '.jobs[]|.name+": "+.conclusion+" | "+([.steps[]|select(.conclusion=="failure")|.name]|join(","))'`
  On failure: `XDG_CACHE_HOME=$TMPDIR/cache gh run view 52012689417 --log-failed > $TMPDIR/f.log`, grep
  `FAIL |error:|undefined symbol|!!`. gtk-smoke prints build errors itself and the first 20 error lines of
  the browser log. On success, look at the screenshot (download artifact `gtk-smoke`; the
  `productionresultssa<N>.blob.core.windows.net` host varies, read it from the sandbox violation), then mark S6 done.
- Blockers / owner needed: none.
- Found, not fixed: none.
- Notes:
  - Untested guesses in tests/gtk-smoke.mjs: `k.display.wins[].{visible,title,x,y,w,h}` (taken from the
    port's tests/page.mjs) and window coordinates being relative to `#s`. If only the click fails, the test
    still passes with "(click not confirmed)".
  - Chrome must support JSPI (stable Chrome on ubuntu-24.04 runners does).
  - `gh` calls from the Codespace need `api.github.com` allowed in the sandbox.

### 2026-12-26 — S6: GTK smoke test — done
- Done: run 52012689417 built and linked test-gtk.c (app.wasm 15.5 MB, app.js 0.9 MB, root.img 1.6 MB)
  and showed a 472x449 window, but the test failed because it matched on the window title, which the
  display reports as ''. Fixed by matching on size (commit 9e011aa). Run **52014170256** passed in 1.7 min
  (deps1/deps2 prefix caches hit — cache reuse now confirmed): window found, button click reached the
  program (`clicked 1`), no page/worker errors. Screenshot (artifact `gtk-smoke`, gtk-smoke-clicked.png)
  shows the full test UI: CSD title bar "GTK on wasm", label "clicked 1", buttons, entry, combo, scale,
  cairo-drawn circle. The GTK/JSPI stack works in headless Chrome.
- State: S block (S1–S6) complete. `deps.yml` = deps1 → deps2 → gtk-smoke; with caches, ~2 min.
- Next step: E1 — numeric libraries (LAPACK/BLAS choice in `docs/notes/lapack.md`, fftw3, gmp, mpfr),
  built with the port's flags and cached. These are not in the port's sources.txt: they need our own
  URLs + sha256 in `vendor/VERSIONS` (scripts/deps.sh currently only takes the port's lists — extend it).
- Blockers / owner needed: none.
- Found, not fixed: the window title set by GTK never reaches the port's display object (`k.display.wins[].title`
  stays ''), although GTK draws it in the client-side title bar. Harmless for now; may matter for a window list/taskbar.
- Notes:
  - Fetching an artifact into the Codespace: run `gh run download` once, read the blob host from the sandbox
    violation (`productionresultssa<N>.blob.core.windows.net`), and re-run with it allowed.
  - This session ran S1–S6 (owner's repeated requests), far beyond the one-chunk rule.

### 2026-12-26 — E1: Numeric libraries — split (E1a done, E1b todo)
- Done: commits 3cd8373 644e64f: CI job `numeric` in `.github/workflows/deps.yml` (independent
  of deps1/deps2) builds OpenBLAS 0.3.34 (`TARGET=WASM128_GENERIC C_LAPACK=1 NOFORTRAN=1`, single-threaded),
  fftw 3.3.11, gmp 6.3.0, mpfr 4.2.2 with the port's env.sh flags (`scripts/build-numeric.sh`), caches the
  prefix (`numeric-<hash>`) and uploads artifact `numeric-prefix` (only these libs + headers + .pc).
  `scripts/numeric-smoke.sh` + `tests/numeric-smoke.c` run in Node: run **52016937138** passed —
  PASS ddot, fftw, gmp, mpfr. Build times (s): openblas 145, fftw 62, gmp 55, mpfr 36. Sizes:
  libopenblas_wasm128-r0.3.34.a 10.8 MB (libopenblas.a is a symlink), libfftw3.a 1.1 MB, libgmp.a 0.8 MB,
  libmpfr.a 0.7 MB. LAPACK choice and reasons: `docs/notes/lapack.md`.
  Our own tarball pins: `vendor/sources.txt` + `vendor/sources.sha256` (port's format); `scripts/deps.sh`
  now also looks there and takes an optional 3rd arg (build script). `NUMERIC_TARBALLS/NUMERIC_LIBS` in VERSIONS.
- State: E1a done. LAPACK is **not usable yet**: OpenBLAS's C LAPACK mixes `int` and `void` return types
  for the same routines (defs vs extern decls; its `interface/lapack` overrides are `int`), and gretl's
  `clapack_double.h` declares 327 routines `int`. On wasm each mismatch is a trap. Whole-archive link of
  libopenblas.a: **111 symbols** mismatched (list in artifact `numeric-smoke` of run 52016937138,
  `openblas-mismatches.txt`, details in `openblas-whole.log`). First run (52015500079) also showed
  `wasm-opt` "parse exception: popping from empty stack" when LAPACK calls were linked (maybe the mismatch stubs).
- Next step: E1b. Download artifact `numeric-smoke` from run 52016937138 (blob-host trick below), read the
  mismatch list, then write the build-time normalisation proposed in `docs/notes/lapack.md` (LAPACK → `int`,
  BLAS → `void`) as a step in `b_openblas` before `make`. Check gretl's own BLAS declarations first
  (grep `dgemm_\|ddot_` in gretl's lib/src). Done when numeric-smoke reports 0 mismatches and passes with
  `-DWITH_LAPACK` added to its emcc line. Source tarball for local inspection: no emsdk in the Codespace;
  `curl` the OpenBLAS tarball into the scratchpad (github.com + release-assets.githubusercontent.com).
- Blockers / owner needed: none. (If the normalisation gets out of hand, the alternative — LLVM flang for
  wasm compiling reference LAPACK — is a new toolchain and would need the owner's go-ahead.)
- Found, not fixed: every edit to `deps.yml`, `scripts/deps.sh` or `VERSIONS` changes the deps1/deps2 cache
  keys and rebuilds the GTK stack (~11 min of CI). Consider narrowing those keys (e.g. hash only the
  DEPS* lines) in a later housekeeping chunk.
- Notes:
  - The `numeric` job always runs setup + smoke test (also on a prefix-cache hit); the cache key leaves
    out the test files, so changing only the test does not rebuild the libraries.
  - Job logs: `gh api --allow-escape-sequences repos/webgretl/gretl-web/actions/jobs/<job id>/logs`
    (needs api.github.com plus the redirect hosts; without the flag gh refuses the log).
  - OpenBLAS flags go in `COMMON_OPT`, not `CFLAGS` (getarch is host-built with gcc).
  - gretl's configure (E2) should be given `-lopenblas` as its LAPACK/BLAS library.

### 2026-12-26 — E1b: LAPACK return types for wasm — done
- Done: `scripts/openblas-void.py` (run by `b_openblas` in `scripts/build-numeric.sh` before `make`) gives
  every LAPACK subroutine in OpenBLAS 0.3.34 the return type `void` (186 files, idempotent, self-checking);
  `xerbla_` stays `int (char *, integer *, ftnlen)`. Run **52022422363** (commit c6bb98d) passed: whole-archive
  link of libopenblas.a reports **0 signature mismatches** (was 111), and the smoke test now includes LAPACK:
  PASS ddot, dgesv, dpotrf, dsyev, fftw, gmp, mpfr. Prefix cache `numeric-<hash>` saved; artifact `numeric-prefix`.
  Details and reasons: `docs/notes/lapack.md`.
- State: E1 complete (E1a + E1b). Libraries for E2 are in artifact `numeric-prefix` (job `numeric`); the GTK
  stack is in `deps2-prefix`.
- Next step: E2 — configure libgretl. Restore `numeric-prefix` (and `deps1-prefix` for glib/libxml2/zlib) into
  one prefix, give gretl's configure `-lopenblas` as its LAPACK/BLAS library.
- Blockers / owner needed: none. FYI: gmp is now fetched from ftp.gnu.org instead of gmplib.org, which
  refused connections from the CI runner (run 52021203873, 4 × curl timeouts); same pinned sha256.
- Found, not fixed: deps1/deps2 cache keys hash all of `deps.yml`/`deps.sh`/`VERSIONS`, so numeric-only
  edits rebuild the GTK stack (~11 min CI); see the E1 entry.
- Notes:
  - **E3 must patch gretl's `lib/src/clapack_double.h`**: it declares 327 LAPACK routines `int`; under wasm they
    must be `void` (`patches/gretl/`, `#ifdef __EMSCRIPTEN__`). gretl never uses those return values
    (checked lib/src, plugin, cli at 2118d7a). Treat any wasm-ld `function signature mismatch` warning in the
    gretl link as a bug: it becomes a runtime trap.
  - Programs linking OpenBLAS need memory growth: the default 16 MB heap gave `Aborted(OOM)` on the first
    LAPACK call. The smoke test uses the port's link.sh settings
    (`-sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=64MB -sMAXIMUM_MEMORY=4GB -sSTACK_SIZE=2MB`).
  - OpenBLAS also compiles `lapack-netlib/SRC/DEPRECATED/*.c` (dgeqrs, dgelqs, ...); the first version of the
    script missed them. Some f2c declarations wrap lines inside the parameter list — match with `\s*`.
  - 4 build cycles this session (one lost to the gmplib.org outage).

### 2026-12-26 — E2: Configure libgretl — done
- Done: new workflow `.github/workflows/engine.yml` (job `libgretl`) restores the deps1 and numeric prefixes from
  deps.yml's caches (same keys, fail-on-cache-miss) and runs `scripts/gretl-configure.sh`, which fetches gretl at
  GRETL_COMMIT into `$GW/gretl`, applies `patches/gretl/*.patch` (none needed) and configures in `$GW/build/gretl`
  with the port's env.sh. Run **52024334525** (commit 11ec1ee): configure exit 0, all Makefiles + config.h
  written. Options, environment and results: `docs/notes/gretl-configure.md`. Artifact `gretl-configure`
  (config.log, config.h, configure.out).
- State: libgretl is configured, not yet compiled. engine.yml takes ~3 min (setup dominates).
- Next step: E3 — add a build step to `scripts/gretl-configure.sh` (or a new `scripts/gretl-build.sh` in
  engine.yml): `make -C $GW/build/gretl/lib` (libgretl static) with output to a log; grep `error:` and
  `signature mismatch`. First patch needed: `lib/src/clapack_double.h` LAPACK declarations `int` → `void`
  (see docs/notes/lapack.md). Then recalibrate ROADMAP session estimates (E3 rule).
- Blockers / owner needed: none.
- Found, not fixed: gretlcli needs readline (`cli/gretlcli.c` includes it unconditionally); options listed in
  docs/notes/gretl-configure.md, decide in E5. Because readline is missing, configure prints an advice message
  instead of its "Configuration:" summary — read configure.out instead.
- Notes:
  - The port's `bin/gw-*` wrappers are stored without the execute bit; every script using them must `chmod +x`
    (deps.sh and gretl-configure.sh do; ci-setup.sh doesn't — changing it would change the dep cache keys).
  - engine.yml depends on deps.yml's caches existing for the current file hashes; if `vendor/VERSIONS` changes,
    run deps.yml first (it triggers on the same push) and re-run engine.yml after it finishes.
  - 2 CI cycles this session.

### 2026-12-27 — E3: Compile libgretl — done
- Done: `scripts/gretl-build.sh` (engine.yml step "Build libgretl", after configure) runs `make buildstamp`
  then `make -k` in `$GW/build/gretl/lib`, and links the whole archive once with all dependencies to check
  for undefined symbols and signature mismatches. Run **52029474809** (commit 306bd9c): `libgretl-1.0.a`
  4.25 MB, 143 objects, make 18 s; whole link OK, **0 undefined symbols, 0 signature mismatches**.
  Artifact `libgretl` (config.log, config.h, configure.out, lib-build.log, lib-errors.txt, whole-link.log,
  undefined.txt). Roadmap recalibrated (note under "Rough total" in ROADMAP.md: ≈40 sessions holds).
- Fixes (3 CI cycles):
  1. `patches/gretl/0001-lapack-void-subroutines.patch`: `clapack_double.h` declares 320 LAPACK
     subroutines (+ BLAS dtrsm_/dtrmm_) as `LAPACK_SUBR` = `void` under `__EMSCRIPTEN__`, `int` otherwise.
     Left `int`: dlamc1/2/4/5_ (int in LAPACK), dlasd9_ (gone from LAPACK). Names were checked against
     OpenBLAS's normalised definitions.
  2. `build.h` missing → `make -C $B buildstamp` first (host tool `builddate`, HOSTCC=gcc).
  3. strptime/setenv/localtime_r/strnlen/M_SQRT2 undeclared → `-D_BSD_SOURCE -D_XOPEN_SOURCE=700` in CFLAGS
     (libgretl.h defines then undefines _GNU_SOURCE around <stdio.h>; harmless on glibc, hides them on musl).
     Could be upstreamed as "don't #undef _GNU_SOURCE", but the flag needs no patch.
  4. FE_INVALID etc. undefined (wasm has no FP exception flags) → `ac_cv_header_fenv_h=no`: gretl's own
     no-fenv fallback. Behaviour difference recorded in the new `docs/gaps.md`.
  5. Whole-link check: `pkg-config --libs glib-2.0` adds `-pthread` → `--shared-memory` link error; strip it
     (the port's gw-emcc does the same). The check now fails the job if the link fails.
  Also: `-Werror=incompatible-function-pointer-types` added to gretl's CFLAGS (CLAUDE.md); no errors.
- State: libgretl compiles and links cleanly against deps1 + numeric prefixes. Plugins, gretlcli not built.
- Next step: E4 — plugins: `make -k -C $GW/build/gretl/plugin` (add to gretl-build.sh), then a static
  dlopen/dlsym table modelled on the port's `runtime/gwdl.c` (read it in the port checkout: `$GW/port/runtime/`).
  Check how gretl loads plugins (`lib/src/plugins.c`: `get_plugin_function`, `gretl_dlopen`).
- Blockers / owner needed: none.
- Found, not fixed: none new (readline for gretlcli still open, see E2 entry).
- Notes:
  - Compiler warnings are hidden by the port's `-w`; only default-error diagnostics show. If a later chunk
    needs warnings, build with `WARN=` (env.sh uses `${WARN--w}`).
  - The whole-link check uses `-sERROR_ON_UNDEFINED_SYMBOLS=0` so undefined symbols are listed, not fatal.

### 2026-12-27 — E4: Plugins, static — done
- Done: `scripts/gretl-plugins.sh` (engine.yml step "Plugins") builds gretl's plugins, namespaces them with the
  port's `tools/mkmodules.py` into a static table (`modtab.c`) served by the port's `runtime/gwdl.c`
  dlopen/dlsym, packages `$GW/gretl-out/{libgretl-1.0.a,libgretlplugins.a,modtab.o,gwdl.o}`, and runs
  `tests/plugins-smoke.c` in Node. Run **52038508493** (commit 443d566): 42/42 plugins built (12 s), table
  42 modules / 269 functions, link with 0 undefined symbols and 0 signature mismatches, **83 of 99 plugin
  functions reachable through libgretl's get_plugin_function(), 0 unexpected** (the 16 others: GUI-only
  plugins, built in G2, and regls_xv_mpi, MPI only). Details: `docs/notes/plugins.md`.
- Patches added: `0002-csvdata-try-http-without-curl.patch` (csvdata.c called try_http, which only exists
  with cURL — a gretl bug in any --disable-www build; guard is USE_CURL), `0003-rqfnb-void-blas-lapack.patch`
  (quantreg plugin's own BLAS/LAPACK prototypes `int` → `void` under __EMSCRIPTEN__).
- **Correction to E3:** E3's whole-link check used `-sERROR_ON_UNDEFINED_SYMBOLS=0`, under which wasm-ld
  imports undefined symbols silently, so its "0 undefined" was meaningless (try_http and gw_ffi_caller
  were in fact undefined). Fixed: `gretl-build.sh` now links with undefined symbols as errors and with the
  port's `runtime/library_gw.js` (gw_ffi_caller, for the port's libffi shim used by glib/gobject).
- State: engine (libgretl + 42 plugins) links into one program and runs in Node. gretlcli not built.
- Next step: E5 — gretlcli in Node: decide readline (see docs/notes/gretl-configure.md; a stub via
  `CROSS_READLINE_LIBS`/`READLINE_CFLAGS` is smallest), build `cli/gretlcli.c` linked like
  `tests/plugins-smoke.c` (link line in `scripts/gretl-plugins.sh`), add gretl's `share/` data (sample
  dataset, e.g. data4-1.gdt) to the Node FS (`--preload-file` or NODERAWFS), run an OLS script with `-b`.
- Blockers / owner needed: none.
- Found, not fixed: GUI-dependent plugins (xls/xlsx/ods import etc.) are absent from the engine build —
  recorded in docs/gaps.md; matters for E8's console.
- Notes:
  - engine.yml now has `concurrency` (cancel-in-progress), `timeout-minutes: 30` for the job and 10 for
    "Set up": run 52036212515 hung >10 min in ci-setup.sh, and the Codespace's gh token **cannot cancel
    runs** (HTTP 403). Cause of the hang unknown (logs only appear when a job ends).
  - The plugin list comes from the configured Makefile via a print rule (`make -f Makefile -f print.mk
    print-PLUGINS`); `make -p` shows unexpanded `$(...)`.
  - 6 CI cycles this session (one lost to the hang) — the session limit.

### 2026-12-27 — E5: gretlcli in Node — done
- Done: `scripts/gretl-cli.sh` (engine.yml steps "Native gretl (reference)" + "gretlcli in Node") compiles
  `cli/gretlcli.o` with gretl's Makefile, links `$GW/gretl-out/gretlcli.{js,wasm}` (6.2 MB wasm) and runs
  `tests/e5-ols.inp` (`open .../ramanathan/data4-1.gdt`, `ols price const sqft`) with `gretlcli -b` in Node,
  then compares with native gretlcli (Ubuntu 24.04 package, gretl 2023c) via `tests/compare-model.py`
  (all numbers from "Model 1:" on, rel. tol 1e-6). Run **52040359821** (commit bd4768b): **8 numeric lines,
  0 differences** — const 52.3509 (s.e. 37.2855), sqft 0.138750 (0.0187329), R² 0.820522, F 54.86051.
- How: readline → `runtime/readline-stub/` (header + rl_gets/initialize_readline/rl_bind_key/rl_done/readline;
  passed as `READLINE_CFLAGS` to cli's make; configure keeps have_readline=no so complete.c isn't built).
  Node → `-sNODERAWFS=1 -sENVIRONMENT=node -sEXIT_RUNTIME=1 -sSTACK_SIZE=8MB`, and `runtime/node-env.js`
  (pre-js) copies GRETL_HOME/HOME/GRETL_WORKDIR/... from process.env into emscripten's ENV
  (`-sDEFAULT_LIBRARY_FUNCS_TO_INCLUDE='$ENV'`). `GRETL_HOME=$GW/gretl/share/` (gretl's source share/ has
  the installed layout). Usage: `GRETL_HOME=<gretl>/share/ node gretlcli.js -b script.inp`.
- State: the engine runs real gretl scripts in Node with output matching native gretl. No gretl patches added.
- Next step: E6 — test harness: run gretl's own `tests/` and `unittests/` (see their layout in the gretl
  checkout) with native and wasm gretlcli, diff with numeric tolerance (generalise tests/compare-model.py),
  write a CI summary. Decide the native reference: Ubuntu's gretl 2023c (fast, version skew) vs building
  native gretl at GRETL_COMMIT in CI (same version; ~1–2 min build with `make`; probably the right choice).
- Blockers / owner needed: none.
- Found, not fixed: start-up prints "Failed to fork (Function not implemented)" — gretl runs `ldd` to detect
  BLAS (docs/gaps.md). Will show up as stderr noise in E6 diffs; a small patch could fix it (E7).
- Notes:
  - Ubuntu's `gretl` package doesn't contain the textbook datasets (separate data package): reference runs
    use the data files from the pinned gretl sources.
  - In the CI log the wasm output is printed after the native run; compare-model output follows it.
  - 2 CI cycles this session.

### 2026-12-27 — E6: Test harness — done
- Done: `tests/harness.py` + `harness` job in engine.yml (after `libgretl`, which now uploads artifact
  `gretl-wasm`). Native reference built from the same patched sources by `scripts/native-gretl.sh` (fetch shared
  via new `scripts/gretl-fetch.sh`, also used by gretl-configure.sh); wasm `tests/nistcheck` built in
  `scripts/gretl-cli.sh` (link flags factored into `NODEFLAGS`). Run **52044354925** (commit ba3e4d7): 158 cases
  in 26 s — **PASS 132, BOTH-FAIL 17, DIFF 4, WASM-FAIL 5, NATIVE-FAIL 0**. Design, normalisations and the
  E7 work list: `docs/notes/harness.md`.
- State: the engine is measured against native gretl on every engine.yml run (summary in the job summary,
  outputs in artifact `harness`). The job doesn't fail on differences.
- Next step: E7 — start with the 5 WASM-FAILs (one cause: "Failed to parse data values at obs 1",
  gretl_xml.c:3327, on abdata/np/arma/klein .gdt; lead: the compressed-.gdt read path). Reproduce locally
  without CI by reading `runs/<case>/wasm.err` in the harness artifact; then plugin data files (urcdata.bin),
  nistcheck 7 vs 8 digits, ksmooth, geoplot (list in docs/notes/harness.md).
- Blockers / owner needed: none. (Owner's call, later: tests/nist-nls fetches data from NIST — a new domain;
  tests/rng needs TestU01. Both excluded.)
- Found, not fixed: none beyond the E7 list.
- Notes:
  - Harness pitfalls found on the way (all fixed): stdout/stderr must be compared separately; native gretl
    ignores GRETL_HOME in favour of its installed share (so both use that tree); native nistcheck must run in
    its build dir (finds plugins via ../plugin/.libs); paths passed to the harness must be absolute.
  - `--from-runs <artifact dir>` recomputes the comparison from saved outputs without CI — use it when only
    normalisation changes.
  - Artifact downloads: the blob host varies (productionresultssa1…32); allowing the whole list works.
  - 5 CI cycles this session (one: workflow path filter missed scripts/native-gretl.sh).

### 2026-12-27 — E7: Engine fixes, batch 1 — done
- Done: harness is clean. Run **52052116658** (commit b3da7bb): 158 cases — **PASS 139, BOTH-FAIL 18, DIFF 0,
  WASM-FAIL 0, NATIVE-FAIL 0, NONDET 1** (E6: 132/17/4/5/0). One engine bug: musl's `strtod()` sets errno=EINVAL
  on no conversion ("NA"), which gretl reads as a parse error → new `patches/gretl/0004-strtod-no-einval.patch`
  (fixed all 5 WASM-FAILs and the geoplot stderr). Harness: wasm gets `GRETL_PLUGIN_PATH` (plugin data files),
  `NONDET` list (run_ksmooth: unseeded RNG), nistcheck judged by gretl's 6-digit pass mark (Filip.dat differs by
  BLAS rounding), nistcheck program path normalised. Details: `docs/notes/harness.md` § E7.
- State: wasm libgretl + plugins match native gretl on all of gretl's unittests/tests apart from documented
  cases. No E7b needed.
- Next step: E8 — web console (`web_session.c` + minimal page in a Web Worker). It must put the plugin data files
  (PLUGIN_DATA in gretl's plugin/Makefile: urcdata.bin, dwdata.gz, dfgls-*.bin, …) under
  `/gretl/lib/gretl-gtk2/data/` and gretl's share tree under GRETL_HOME in the virtual FS.
- Blockers / owner needed: none. (Still the owner's call, later: tests/nist-nls needs NIST downloads, tests/rng
  needs TestU01.)
- Found, not fixed: `run_qform_speed.inp` is a timing assertion; failed natively in this run (BOTH-FAIL), passed
  in E6 — flaky under CI load. The start-up "Failed to fork" (BLAS detection via ldd, docs/gaps.md) is still only
  dropped by the harness, not patched.
- Notes:
  - The strtod wrapper covers files including libgretl.h only; glib's g_ascii_strtod and plugin/libsvm (C++)
    are not covered — suspect them first if an errno-related parse error appears there.
  - Diagnosed from the E6 artifact plus a local gretl checkout (`GW=$TMPDIR/gw scripts/gretl-fetch.sh`), no
    local wasm build needed; `--from-runs` verified the harness changes before CI.
  - 1 CI cycle this session.

### 2026-12-27 — E8: Web console — done
- Done: browser console. `runtime/web_session.c` (gretlcli.c included with main renamed; persistent
  `gw_init`/`gw_run`/`gw_workdir`), `runtime/web-env.js`, `scripts/gretl-web.sh` (share tree + plugin data
  preloaded at /gretl, link, Node test), `web/console/{index.html,app.js,worker.js}` (Web Worker, editor,
  command line with history, output, upload/download/delete), tests `tests/web-session.cjs` (Node, 12 checks)
  and `tests/web-browser.mjs` (headless Chrome, 7 checks). Run **52054582865**: all checks pass; page loads
  gretl in 0.5 s on the runner; harness unchanged (PASS 140, DIFF 0, WASM-FAIL 0). Details:
  `docs/notes/web-console.md`; new gaps (plots, help text, Stop resets the session, no persistence,
  network) in `docs/gaps.md`.
- State: CI artifact `web-console` is a complete static site (wasm 6.2 MB + data 5.0 MB). Nothing deployed.
- Next step: E9 ⚑ [owner] — the owner tries the console: download artifact `web-console` of the latest
  engine.yml run (`gh run download <id> -n web-console -D site`), serve it (`cd site && python3 -m http.server`),
  open http://localhost:8000/ (in a Codespace: the forwarded port). Deploying to GitHub Pages needs the
  owner's approval.
- Blockers / owner needed: E9 is an owner chunk.
- Found, not fixed: none.
- Notes:
  - No JSPI and no cross-origin isolation needed. Needs wasm SIMD and wasm exception handling; the minimum
    browser versions depend on which exception encoding emsdk 7.0.5 emits — not checked yet (only Chrome on
    the runner was tested).
  - 5 CI cycles this session (1 superseded): .data path in Node test, missing `cli_read_rc()` at init,
    two test-regex fixes.

### 2026-12-27 — E9: Console release — blocked
- Done: downloaded artifact `web-console` of run 52054582865 (commit 8fb03bc; later commits are docs only)
  and served it in the Codespace on port 8000 for the owner to try. Checked: `index.html` and
  `gretl-web.wasm` served (200, `application/wasm`).
- State: the repo has no GitHub Pages site (`gh api repos/webgretl/gretl-web/pages` → 404) and no Pages
  workflow. Nothing deployed, `main` untouched. The owner hasn't given feedback or deploy approval yet.
- Next step: ask the owner for (1) feedback on the console and (2) approval to deploy. If approved: add a
  workflow that publishes the `web-console` build to Pages from `main`, merge `dev` into `main`, enable
  Pages with source "GitHub Actions". Then verify https://webgretl.github.io/gretl-web/ loads.
- Blockers / owner needed: yes, owner feedback and deploy approval.
- Found, not fixed: none.
- Notes:
  - Serve locally: `gh run download <id> -n web-console -D site && cd site && python3 -m http.server 8000`;
    in a Codespace, open the forwarded port 8000. In the Claude sandbox the server must run unsandboxed or
    the port forward can't reach it.
  - Still worth checking before release: the console in Firefox and Safari (only Chrome has been tested).

### 2026-12-27 — E9: Console release — done
- Done: owner feedback on the console: OLS output matches native gretl, upload/download work, look and feel
  approved; owner approved the deploy. Added `.github/workflows/pages.yml` (publishes artifact `web-console`
  of a successful engine.yml run on `main`; also runnable by hand). Fast-forwarded `main` from 9bb5d39 to
  6948a70 (all of S1–E8 plus the pages workflow; no force-push). Pages run 52158728805 deployed it.
  engine.yml now also runs when pages.yml changes (1a0a335). Added `patches/gretl/0005-blas-detect-no-ldd.patch`:
  `detect_blas_via_ldd()` returns BLAS_UNKNOWN under `__EMSCRIPTEN__`, so the start-up "Failed to fork
  (Function not implemented)" is gone (docs/gaps.md updated).
- State: the console is live at https://webgretl.github.io/gretl-web/ (page 200, `gretl-web.wasm` served as
  `application/wasm`, checked with curl). The owner tested it in Chrome, Firefox and Safari. The live site is
  still the build from before patch 0005; it is updated the next time `dev` is merged into `main` (owner's
  go-ahead needed) and engine.yml succeeds there.
- Next step: G1 — gtksourceview against the port's GTK. Also check that engine.yml on `dev` with patch 0005 is
  green and the harness still shows no differences (see the commit after this entry).
- Blockers / owner needed: none.
- Found, not fixed: `tests/harness.py` still drops the "Failed to fork" line (DROP list); harmless, can go once
  0005 is confirmed.
- Notes:
  - Actions caches are per branch: engine.yml failed on `main` (deps1 cache miss) until deps.yml had run on
    `main`. Caches made on `main` (the default branch) are visible to `dev` too.
  - The Pages source had to be set to "GitHub Actions" by the owner (Settings → Pages). The Codespace token
    can't enable Pages, re-run runs or dispatch workflows (all 403): only pushes start runs.
  - Deploy path: push to `main` → engine.yml → on success pages.yml (workflow_run) → Pages.

### 2026-12-27 — G1: gtksourceview — done
- Done: gtksourceview **4.8.4** (gretl's configure prefers gtksourceview-4 with GTK 3) builds as a static
  library against the port's GTK 3.24.52. Pinned in `vendor/VERSIONS` (`GUI_TARBALLS`, `GUI_LIBS`), URL and
  SHA-256 (checked against GNOME's .sha256sum) in `vendor/sources.*`. Recipe `scripts/build-gui-deps.sh` (run
  through `scripts/deps.sh`, like build-numeric.sh); check `scripts/gui-deps-check.sh`. New workflow
  `.github/workflows/gui.yml`, job `gui-deps`: restores the deps2 cache (builds parts 1+2 itself on a miss),
  builds the GUI libraries, caches the result as `gui-deps-<hash>`. Run **52171553034**: built in 14 s,
  172 language specs, a test file using GtkSourceView compiles, 490 `gtk_source_*` functions defined.
- State: G1 done. G2 started (see next entry).
- Next step: see the G2 entry.
- Blockers / owner needed: none.
- Found, not fixed: none.
- Notes:
  - gtksourceview 4.8.4's meson.build hardcodes `shared_library()` and always builds tests/ and testsuite/
    executables; the recipe seds it to `library()` (the port's cross file sets default_library=static) and
    drops the two test subdirs. Data files (language-specs, styles) install to `prefix/share/gtksourceview-4`;
    G3 must put them in the virtual FS.
  - Use `emnm`, not `llvm-nm` (not on PATH in CI).
  - Owner asked for G1–G3 in one session (overriding "one chunk per session"); the other stop rules applied.

### 2026-12-27 — G2: Configure and compile the GUI — stopped
- Done: `scripts/gretl-configure.sh` takes `GRETL_GUI_OPTS` (default `--disable-gui`, so the engine build is
  unchanged; engine run 52171857004 green). `scripts/gui-build.sh` configures with `--enable-gui`, builds
  libgretl (gretl-build.sh), then compiles every object of `gui/` with `make -k` (no link) and lists errors
  by file. gui.yml job `gui-compile` (needs `gui-deps`) restores the numeric + gui-deps caches and runs it.
- State: run **52172563510**: configure stops — "The --disable-www option is available only if you also give
  the option --disable-gui". gretl's GUI requires libcurl (configure.ac l.662–671, 1174; gui/ uses gretl's
  www functions in database.c, datafiles.c, fncall.c, fnsave.c, gui_addons.c, helpfiles.c, library.c,
  menustate.c, settings.c, toolbar.c, update.c). Nothing of gui/ compiled yet.
- Next step: build libcurl as a GUI library — recommended: curl **8.24.0** (latest release, tarball from
  github.com/curl/curl/releases, no new domain), HTTP only, no TLS, static, via the port's `cm` helper in
  `scripts/build-gui-deps.sh` (e.g. `-DHTTP_ONLY=ON -DCURL_ENABLE_SSL=OFF -DCURL_USE_LIBPSL=OFF
  -DUSE_LIBIDN2=OFF -DCURL_USE_LIBSSH2=OFF -DUSE_NGHTTP2=OFF -DCURL_BROTLI=OFF -DCURL_ZSTD=OFF
  -DENABLE_THREADED_RESOLVER=OFF -DBUILD_CURL_EXE=OFF -DBUILD_SHARED_LIBS=OFF -DBUILD_TESTING=OFF`), add it
  to GUI_TARBALLS/GUI_LIBS, then drop `--disable-www` when `GRETL_GUI_OPTS` is set. Network calls won't work
  in the browser (no sockets) — record that in docs/gaps.md; a fetch()-based route is later work.
  Alternative (gretl's configure accepts `CURL_CFLAGS`/`CURL_LIBS` directly): a small curl shim, as the port
  does for libffi — more glue, so not preferred.
- Blockers / owner needed: none.
- Found, not fixed: none.
- Notes:
  - **Cache trap:** `vendor/VERSIONS` and `vendor/sources.*` are in every cache key (deps1, deps2, numeric,
    gui-deps). Adding curl there makes deps.yml rebuild everything; `gui-deps` falls back to building parts
    1+2 itself (but that re-downloads all tarballs — run 52169736382 failed on a cairographics.org outage),
    while `gui-compile` restores numeric with `fail-on-cache-miss` and will fail until deps.yml has finished.
    Then push again (any gui.yml path) — or first give `gui-compile` the same build-on-miss fallback for numeric.
  - The Codespace token can't dispatch or re-run workflows (403): only pushes start runs.
  - 5 CI cycles this session for G1/G2 (cairographics outage, emnm, cache-hit summary bug, configure);
    stopped before the 6th because the curl change can't give a result in one cycle (cache trap above).

### 2026-12-27 — G2: Configure and compile the GUI — done
- Done: libcurl **8.24.0** (GPG signature checked, Daniel Stenberg's key 27EDEAF2…B71E12C2; static, no TLS, no
  optional libraries) added as a GUI library (`GUI_TARBALLS`/`GUI_LIBS`, `b_curl` in
  `scripts/build-gui-deps.sh`, check in `scripts/gui-deps-check.sh`). `GRETL_GUI_OPTS` now replaces
  `--disable-gui --disable-www` together (engine build unchanged). `gui-compile` builds the numeric libraries
  itself on a cache miss (avoids the cache trap from the previous entry). Run **52176268571**: configure finds
  GTK3 + gtksourceview-4 (config.h: USE_GTK3, USE_CURL, HAVE_GTKSV_COMPLETION), libgretl builds and links
  clean, **all 56 objects of `gui/` compile with 0 errors** under `-Werror=incompatible-function-pointer-types`.
  No gretl patches needed. New gap: GUI network access (docs/gaps.md).
- State: G2 done. Nothing linked yet.
- Next step: G3 — link `gui/` objects + libgretl + plugins + GTK stack with the port's runtime (see the port's
  `link.sh`/`build-test.sh` and our `scripts/gtk-smoke.sh` for the GTK link line), adapt the port's `web/`
  page shell, show gretl's main window in headless Chrome with a screenshot. Put gtksourceview's
  language-specs/styles and gretl's share tree in the virtual FS.
- Blockers / owner needed: none.
- Found, not fixed: engine.yml on `dev` is red (run 52174930435): it ran on the curl push while deps.yml was
  still rebuilding the caches (VERSIONS changed). deps.yml has since finished; the next push touching engine's
  paths will be green. Consider giving engine.yml the same build-on-miss fallback.
- Notes:
  - gretl's configure doesn't print its summary in our setup (it ends with the readline advice); check the
    `checking for GTK3... yes` / `GTKSOURCEVIEW... yes` lines instead.
  - The port's CFLAGS contain `-w`, so "0 warnings" means nothing; errors still show.
  - G2 CI cycles after the restart: 2 (configure-summary check, then green).

### 2026-12-27 — G3: Link and first window — done
- Done: `scripts/gui-link.sh` links the 56 `gui/` objects + libgretl + plugins (modtab/gwdl) + the GTK stack,
  gtksourceview-4, libcurl with the port's `gw_link` (JSPI, worker; its checksigs.py first: **8447 objects,
  34700 functions, 0 with more than one type**), plus a `*_get_type` symtab (mksymtab.py) as the port's
  build-test.sh. It stages a root image (port's mkimage.py): gretl's share tree + plugin data under /gretl,
  `ui/gretlmain.xml`/`gretlmodel.xml`, `gretl-icons.gresource` (mkpnglist built with gcc +
  glib-compile-resources), .lang files and styles, gtksourceview-4 data, fonts, GSettings schemas. Page shell
  `web/gui/index.html` (adapted from the port's test.html, runs `/usr/bin/gretl`). Test `tests/gui-window.mjs`
  (port's driver.mjs). gui.yml job `gui-compile` now: build → plugins (`GRETL_PLUGINS_SMOKE=0`) → link/stage →
  Chrome. New gretl patches: **0006** (no root check: getuid() is 0), **0007** (no GNOME settings lookup in
  dark_theme_active(): GLib aborted on the missing schema). Run **52179872741**: gretl's main window (702x549)
  with menus, toolbar icons, empty variable list, working dir /home/user/gretl. Screenshot: artifact
  `gui-compile` → `t/gui-window.png`; the site: artifact `gui-site` (app.wasm 24.5 MB, root.img 9.5 MB).
- State: G3 done. Not deployed anywhere. Engine on `dev` green (run 52177776089).
- Next step: G4 ⚑ [owner] — go/no-go report (open a sample dataset, OLS through the GUI if possible; checksigs
  is already 0 mismatches over the whole link; write docs/go-no-go.md). Owner decides.
- Blockers / owner needed: G4 is an owner chunk.
- Found, not fixed:
  - Page load logs one 404 (probably favicon.ico); harmless.
  - gretl prints "Couldn't read /home/user/.gretl2rc" at start (first run, no rc file) — expected.
- Notes:
  - Fix cycles for G3: root-check dialog (0006), GSettings abort (0007), one CI "Set up" hang (gui-deps now
    skips set-up on a cache hit). 4 CI runs.
  - The GUI build uses its own libgretl (configured with GUI + curl) — not the engine's. Plugins built with the
    GUI call GTK, so the console-only plugin smoke test is skipped there.
  - The port's display doesn't pass window titles to `k.display.wins` (title ''): tests match on size.

### 2026-12-27 — G4: Go/no-go report — blocked (owner decision)
- Done: owner reported the G3 GUI crashing on a menu click: "function signature mismatch in
  g_cclosure_marshal_VOID__VOID, called from gtk_action_activate" (menu item name not given). New
  `scripts/gui-callcheck.py` (gui.yml step "G_CALLBACK type check"; clang-18 + the port's typescan/funcs.cpp,
  unchanged): run **52182317281** — 1282 G_CALLBACK references in gui/, 608 match, **220 mismatched (117
  handlers, 25 files; gretl.c 124, dialogs.c 30)**, 454 unclear. 121 menu entries (GtkActionEntry) trap like
  the owner's crash, e.g. File › Open data → `open_data(GtkAction*)` (i:v, called as ii:v). Report with all
  counts, the fix approach, a revised estimate (P1–P7 → P1–P4) and a recommendation (Go): `docs/go-no-go.md`.
  Artifact `gui-compile` → `t/callcheck/{mismatches,actions,unclear}.txt`, `callbacks.json`.
- State: G4 report written; the owner decides go/no-go. OLS through the GUI was not possible (Open data traps).
- Next step: owner decision. If Go: (1) owner answers whether the signature fixes may be plain patches instead
  of `#ifdef __EMSCRIPTEN__` blocks (go-no-go.md, "Owner question"); (2) update ROADMAP P1–P7 to the P1–P4
  split in go-no-go.md; (3) start P1 (gretl.c).
- Blockers / owner needed: yes — go/no-go decision and the patch-form question.
- Found, not fixed: none new.
- Notes:
  - checksigs.py (port, in gw_link) finds only functions *defined* with two types — 0 over the whole link — and
    can't see G_CALLBACK casts. The port's typescan check.py counts struct-initialiser callbacks as untyped, so
    it would miss gretl's menu tables; hence our own check on top of funcs' facts.
  - gui-callcheck.py derives a signal's type from the class-struct field of the same name + user_data; when the
    instance is a plain GtkWidget* and classes disagree, it reports "unclear" rather than guessing.
  - The G3 site was served from the Codespace for the owner (gui-site/, untracked; server run unsandboxed).

### 2026-12-27 — G4: Go/no-go report — done (owner decision: Go)
- Done: **Owner decision: Go — continue with the GTK route.** The owner also decided that callback signature
  fixes are plain, unconditional gretl patches (no `#ifdef __EMSCRIPTEN__`), still one topic per patch file;
  recorded as an exception in CLAUDE.md ("Patches to gretl"). ROADMAP: P1–P7 replaced by the P1–P4 split from
  docs/go-no-go.md (P1 gretl.c, P2 other files, P3 checker rules for unclear cases, P4 fixes from P3); P13 now
  needs P1–P4; G4 done.
- State: console stays live as the fallback; GUI work continues with P1.
- Next step: P1 (started in this session, see next entry).
- Blockers / owner needed: none.
- Found, not fixed: none.
- Notes: none.

### 2026-12-27 — P1: Signature fixes: gretl.c — done
- Done: `scripts/gui-cbwrap.py` (reusable for P2/P4): from gui-callcheck's `callbacks.json`, adds a static
  `_cb` wrapper per mismatched handler in one gui/ file, with exactly the type GTK calls (all args gpointer;
  passes the args the handler declares, 0/NULL for ones the signal lacks, returns FALSE where an event signal
  wants a gboolean from a void handler) and points that G_CALLBACK at it. Wrappers go before the top-level
  declaration of the first use; none of gretl.c's references are under #if. Result: plain (no #ifdef)
  `patches/gretl/0008-gui-gretl-c-callback-signatures.patch` — 77 wrappers, 124 references (menu table: 120;
  delete-event exit_check, destroy gtk_main_quit, button-press workdir_dialog1, enter-notify
  show_link_cursor). Run **52183852380**: gretl.c 0 mismatches; total 1282 refs, 732 match, **96 mismatched
  (42 handlers, P2)**, 454 unclear; gui/ compiles 56/56; main window test passes. Engine 52183852435 green.
- State: P1 done. Menu items in the main window's menu bar should no longer trap on the activate call itself
  (not yet verified by clicking: P13); the dialogs they open may still hit P2/P4 mismatches.
- Next step: P2 — run `scripts/gui-cbwrap.py <callbacks.json of the latest gui run> <gretl checkout> <file>`
  for each of the 24 remaining files (artifact gui-compile → t/callcheck/mismatches.txt lists them), one patch
  per topic (e.g. one patch "gui: callback signatures in dialogs" covering the files), check references under
  #if (P1 had none; the script doesn't handle them yet), push, check gui-callcheck = 0 mismatched.
- Blockers / owner needed: none. The owner's served test site (gui-site/, port 8000) was refreshed with this build.
- Found, not fixed: none.
- Notes:
  - Local gretl checkout for patch work: `GW=$TMPDIR/gw scripts/gretl-fetch.sh`, then commit the patched tree as
    a base so `git diff` gives one patch; generate with `git diff -- gui/<file>` plus a header.
  - callbacks.json line numbers refer to the tree with all earlier patches applied.

### 2026-12-27 — P2: Signature fixes: other files — done
- Done: `patches/gretl/0009-gui-callback-signatures.patch` (plain, one topic): `_cb` wrappers for the 42
  mismatched handlers in the 24 other gui/ files (96 references; most common: gtk_widget_destroy on "clicked",
  16 files). `scripts/gui-cbwrap.py` extended: wrappers carry the #if/#ifdef guards all their uses share
  (#else → negated condition; #elif stops the script), move above a block when the first use is inside one that
  another use is outside of; void event handlers that fully handle the event (tool_item_popup, drag_to_move,
  vwin_winlist_popup, window_list_popup, joiner_deleted) return TRUE, others FALSE; name collisions checked only
  in the target file + headers (wrappers are static). Run **52186497767**: gui-callcheck **0 mismatched**
  (1282 refs, 828 match, 454 unclear → P3); gui/ 56/56; main window test passes. Engine 52186497824 green.
- Owner's test of the P1 build (Chrome): works — Model › Ordinary Least Squares runs and shows results.
  Crashed — Plot › X-Y graph, Add › Define new variable, Data › Add observations. File › Open data shows only
  the virtual FS (expected, P12). **To test again with the P2 build** (the owner's served site gui-site/ was
  refreshed with run 52186497767):
  - **Data › Add observations** and **Add › Define new variable**: should now work. Both open dialogs made by
    gretl_dialog_new() (dlgutils.c), which connected gretl_dialog_set_destruction (returns gint) to "realize"
    and, for blocking dialogs, gtk_main (no args) to "show" — both trapped on every such dialog; fixed in 0009.
  - **Plot › X-Y scatter** (call_selector → selection_dialog, the same selector OLS uses): retest; 0009 fixes
    two selector.c handlers, but if it still crashes the likely causes are plotting itself (no gnuplot: P8/P9)
    or one of the 454 unclear callbacks (P3/P4). Please send the console error if it does.
- State: P2 done.
- Next step: P3 — gui-callcheck rules for the 454 unclear references (by reason: ambiguous signal name on a
  plain GtkWidget* 251, GretlToolItem table 87, add_popup_item() 28, gretl callback structs item->func /
  item.callback / entry.callback / child->callback 69, other 19), then list the new mismatches for P4.
- Blockers / owner needed: none (owner retest welcome).
- Found, not fixed:
  - **Regression output isn't column-aligned (owner).** Cause found: gretl asks for "monospace 10"
    (gui/settings.c:115), but in the GUI root image every `/etc/fonts/conf.d/*.conf` is a dead relative symlink
    (`../../../share/fontconfig/conf.avail/…` resolves to `/share/…`, the files are in `/usr/share/…`), so the
    alias rules (60-latin.conf: monospace → Noto Sans Mono, DejaVu Sans Mono) never load and fontconfig falls
    back to DejaVu Sans. Fix: in `scripts/gui-link.sh` copy the fontconfig dir with links resolved:
    `cp -rL "$PREFIX/etc/fonts" "$S/etc/"`. (The port's build-test.sh / our GTK smoke test has the same dead
    links; harmless there.)
- Notes:
  - Local patch work: the gretl checkout in $TMPDIR/gw/gretl had 0001–0008 committed as base before 0009.
  - 1 CI cycle for P2.

### 2026-12-27 — Owner report: context menus in the variable list (investigation, no chunk)
- Report: on a MacBook, Ctrl+click in the main variable list toggles the selection (as on Linux) instead of
  opening the context menu as macOS apps do; right-click / two-finger click and Ctrl+click give no popup.
- Findings:
  1. **Button/modifier mapping (port's `gw-display.js`, unchanged):** `pointerdown` maps DOM `e.button`
     0/1/2 → GDK buttons 1/2/3 (`gdkButton = [1, 2, 3, 8, 9, 1]`); a right-click or two-finger click (Chrome on
     macOS reports `button 2`) reaches GTK as **button 3**. Mac Ctrl+click arrives as `button 0` + `ctrlKey`
     and becomes **button 1 + GDK_CONTROL_MASK** — there is no Mac remap to button 3. `mods()` also maps Cmd
     (metaKey) to CONTROL_MASK on Mac; the browser's `contextmenu` event is suppressed. So Ctrl+click toggling
     the selection is GTK's normal button-1+Ctrl behaviour.
  2. **gretl side:** the list's popup handler is `main_popup_handler` (gretl.c:1392, button-press-event; its
     type matches, not a P1/P2 case). It tests `right_click(event)` (gui/gretl.h:57–67): under `__APPLE__` that
     macro also accepts button 1 + Ctrl, but the wasm build isn't `__APPLE__`, so only button 3 counts. It then
     builds a popup **only if ≥ 1 variable is selected** (`vwin_selection_count`), else returns TRUE with no
     popup; it runs before GtkTreeView's own handler, so a right-click doesn't select the row first.
  3. **Popup items:** built in menustate.c (`build_var_popup`, `build_selection_popup`) with
     `g_signal_connect(item, "activate", G_CALLBACK(var_popup_click | selection_popup_click |
     midas_popup_click))`; these return `gint` but GtkMenuItem::activate is void → a trap **when an item is
     chosen**. gui-callcheck lists them as *unclear* (instance is `G_OBJECT(item)`; 5 classes have "activate"),
     so they belong to **P3/P4**. They don't stop the popup from *appearing*.
- Not determined (needs a run): why a plain right-click on a selected variable shows no popup. Candidates:
  (a) no variable was selected at the time (no popup by design, see 2); (b) the popup GtkMenu (`gtk_menu_popup`,
  no position function) isn't shown by the port's display; (c) an error before `gtk_menu_popup` — the browser
  console would show it. Next check: in the P13 menu test (or a quick headless probe), open a sample dataset,
  left-click a variable, right-click it, screenshot + console log.
- Possible fixes (not done): Mac Ctrl+click → button 3 belongs in the page glue (a small wrapper around the
  port's display, or a remap in our own page script) rather than in the port's file; alternatively a gretl patch
  making `right_click()` also accept Ctrl+button 1 when the page reports a Mac. Decide in P15/P16 (owner testing).

### 2026-12-27 — P3: Checker rules for unclear cases — doing (with a first P4 batch)
- Owner's test (P2 build, Chrome): opened abdata.gdt, chose **Display values from the variable list's
  right-click popup** → "function signature mismatch in g_cclosure_marshal_VOID__VOID", via
  gtk_widget_activate ← gtk_menu_shell_activate_item (no gtk_action_activate). **Handler: `var_popup_click`**
  (gui/menustate.c:634, returns gint), connected at menustate.c:790 with
  `g_signal_connect(G_OBJECT(item), "activate", ...)` in build_var_popup() — *not* through add_popup_item() as
  the owner guessed (add_popup_item's 28 references all match). Data › Display values is a GtkAction
  (`display_selected_cb`, fixed in P1).
- Done (scripts/gui-callcheck.py):
  - rule `add_popup_item()` argument 2 → GtkMenuItem::activate (28 refs, all match);
  - rule `GretlToolItem` initialisers → `ii:v` (func is connected to GtkToolButton "clicked" or a popup
    GtkMenuItem "activate"; 87 refs, 12 mismatched);
  - instance class inference for g_signal_connect when the instance is a plain GObject/GtkWidget: from cast
    macros (GTK_MENU_ITEM(x)) or the call that created the variable (`item = gtk_menu_item_new_with_label()` →
    GtkMenuItem), as the port's typescan origin(). Pitfall fixed: g_signal_connect is a macro, so funcs records
    the whole macro call as each argument's text; `first_arg()` extracts the real first argument.
  - facts saved as `t/callcheck/facts.jsonl.gz` (artifact gui-compile) for local re-checks:
    `GW=<dir> scripts/gui-callcheck.py - <dir with facts.jsonl.gz>` (rewrite /home/runner/work/gretl-web/
    gretl-web/gw in the facts to the local GW, and use a gretl tree with the same patches for line numbers).
- Done (P4 batch 1): `patches/gretl/0010-gui-callback-signatures-2.patch` — wrappers for the 39 new mismatches
  (37 handlers, 13 files): popup handlers var_popup_click, selection_popup_click, midas_popup_click,
  edit_popup_click, help_popup_click, color/plot_popup_activated (gint on void "activate"); gint handlers on
  combo "changed", spin "value-changed", toggle "toggled"; plot_draw (void on "draw"); 12 main/viewer toolbar
  callbacks; 3 window-list menu items. Checked: no code compares item->func with these handlers.
- State: run **52189323669**: 1282 refs, **1142 match, 0 mismatched, 140 unclear**; gui/ 56/56; main window test
  passes; engine 52189323656 green. The owner's served site (gui-site/) was refreshed with this build.
- **Owner retest:** right-click popup › Display values (and the popup's other items) should now work.
- Next step: P3 continued — the 140 unclear, by reason: callbacks stored in gretl structs (`item->func` 23,
  `item.callback` 22, `entry.callback` 18, `child->callback` 6), ambiguous signals where the instance class
  isn't inferable (3 candidate types 30, 2 candidate types 20), `op func` 4, `GCallback[3]` 3, other few. For
  the struct fields: find where each struct's callback is connected (like GretlToolItem) and add INIT/assign
  rules; then P4 batch 2 with gui-cbwrap.py.
- Blockers / owner needed: none.
- Found, not fixed: none new.
- Notes: 2 CI cycles (rules; macro-argument fix verified locally from the saved facts, then patch 0010).

### 2026-12-28 — Page glue: Mac Ctrl+click opens the context menu (owner request, no chunk)
- Owner retest of the P3/0010 build: right-click popup › Display values **works**. Mac Ctrl+click on selected
  variables still toggled the selection (expected, see "Owner report: context menus").
- Done: `web/gui/index.html` (our page script; the port's `gw-display.js` unchanged) adds a capture-phase
  `pointerdown` listener on `window`: on a Mac (same `navigator.platform` test as gw-display.js), a trusted
  primary-button press with Ctrl and without Cmd inside `#s` is stopped and re-dispatched to the same target as
  a DOM button-2 press (Ctrl cleared), which gw-display.js sends to GTK as **button 3**. Cmd+click is untouched
  (gw-display maps Cmd → CONTROL_MASK = multi-select); Ctrl+Cmd+click is untouched too. The release needs no
  remap (gw-display's `up` releases all held buttons). `?mac=1` / `?mac=0` in the URL overrides the platform
  test, so the remap can be tried on Linux/Windows.
- Checked: Node test with mocked events (Mac Ctrl+click → button 2/ctrl off; Cmd, plain, right-click,
  Ctrl+Cmd, Linux, `?mac=0`, synthetic events → passed through). **Owner confirmed on a Mac (2026-12-28):
  Ctrl+click now opens the context menu properly.**
- Behaviour to expect: gretl shows the popup only if ≥ 1 variable is selected, and a right-click doesn't
  select the row first — so select the variable (plain click) before Ctrl+clicking it.
- Next step unchanged: P3 continued (140 unclear references).

### 2026-12-28 — P3 + P4: Checker rules, last signature fixes; fontconfig fix — done
- Owner's session request: P3 rest, P4 batch 2, Mac Ctrl+click, fonts (one-chunk rule lifted for these).
  Mac Ctrl+click was already done and owner-confirmed (entry above), nothing to do.
- Done (scripts/gui-callcheck.py, rules documented in its docstring): FIELD (struct field's declared type
  found in the source: GtkActionEntry.callback, GretlToolItem.func, CalcChild.callback), RETURNS
  (tool_item_get_callback), local GCallback variables/arrays followed to their g_signal_connect, instance
  class from struct members (constructor assignments in the file, else the field's declaration in the file /
  gui/*.h), gretl constructors (CTOR: obs_button_new, combo_box_text_new_with_entry), PARAM (2 parameters only
  ever given spin buttons), the handler's own first parameter type as last resort, NOSLOT (event-after,
  icon-press/-release), NOT_SIGNAL (GtkTreeDrag*Iface etc. are vfuncs), widget-only candidates when the
  instance is a GtkWidget, VIA gretl_opts_combo_full / VIA_TYPE vwin_menu_add_radios. `func == G_CALLBACK(f)`
  comparisons (4 toolbar handlers) are not calls: excluded and listed in `t/callcheck/compared.txt`.
- Done (P4 batch 2): `patches/gretl/0011-gui-callback-signatures-3.patch` — wrappers for 10 handlers in 6 files:
  open_file_from_filelist / open_examples_dir (i:v on GtkAction activate: **File › recent files and the
  example-script folder menus trapped**), update_string_arg / update_arg / update_return / update_return_2
  (fncall.c, gboolean on "changed": function-call dialogs), update_active_func (fnsave.c),
  arma_estimator_switch (selector.c, ARMA dialog estimator combo), textview_event_after (gboolean on void
  event-after: script/help windows), dummy_call (database browser toolbar). Checked: none is compared or used
  with g_signal_handlers_*_by_func.
- Done (fonts): the P2 "Found, not fixed" fontconfig fix had **not** been applied; now `cp -rL` in
  scripts/gui-link.sh:45. Checked: the new root.img holds 50 `<family>monospace</family>` (old: 25), i.e. the
  conf.d alias files are real copies. Owner check: regression output should now be column-aligned.
- State: run **52202034352**: gui-callcheck **1278 refs, 1278 match, 0 mismatched, 0 unclear**; gui/ 56/56;
  main window test passes. Engine 52202034289 green. The owner's served site (gui-site/) was refreshed.
- Codespace setup: this Codespace had only python3-minimal (no http.server, concurrent, …).
  `.devcontainer/devcontainer.json` now installs python3 (postCreateCommand). The served site currently runs
  with a Node static server (scratchpad serve.mjs) — after a rebuild, `python3 -m http.server 8000` works again.
- Local re-check recipe (no CI): `GW=$TMPDIR/gw scripts/gretl-fetch.sh`; download artifact gui-compile; copy
  `t/callcheck/facts.jsonl.gz` to a dir D (rewrite /home/runner/work/gretl-web/gretl-web/gw → $GW if needed);
  `GW=$TMPDIR/gw python3 scripts/gui-callcheck.py - D`. The checker reads gretl source lines, so the local
  tree must carry the same patches as the facts' build.
- Next step: the next chunk in ROADMAP order, **P8 gnuplot**. Owner retest welcome: File › recent files,
  a function package call dialog, the ARMA dialog, regression output alignment.
- Blockers / owner needed: none.
- Found, not fixed: gui-callcheck covers only G_CALLBACK; function pointers passed without G_CALLBACK (e.g.
  gretl's own callback tables, g_idle_add, GDestroyNotify, qsort comparators) are not checked — P13's menu
  test is the safety net.
- Notes: 1 CI cycle (P3 rules developed locally against the saved facts).

### 2026-12-28 — P8: gnuplot — doing (CI result pending)
- Source (owner decision 2026-12-28): **gnuplot 6.0.6** release tarball from SourceForge (new download domain,
  approved; github.com/gnuplot/gnuplot is a stale mirror that stops at 6.0.rc2, Sept 2023). Pinned in
  vendor/sources.txt + sources.sha256 (sha256 9d39d849…004e; md5 matches SourceForge's listing); GUI_TARBALLS /
  GUI_LIBS in vendor/VERSIONS.
- Done (not yet verified by CI):
  - `scripts/build-gui-deps.sh` b_gnuplot: configure like the port's ac() (--without-x/qt/wx/lua/latex/gd/caca/
    libcerf/amos, builtin readline, --disable-plugins, --with-cairo; fails unless HAVE_CAIROPDF), then
    `make -C src -k gnuplot` — the standalone link is ignored; all `am_gnuplot_OBJECTS` must exist and are
    copied to `$PREFIX/lib/gnuplot/` (cached with the gui-deps prefix).
  - `scripts/gui-link.sh`: the port's `tools/wasmsym.py gnuplot_` namespaces every symbol gnuplot's objects
    define; a 4-line python step (wasmsym.Obj) renames only gretl.o's `__main_argc_argv` → `gretlapp_…`;
    `runtime/gw-progs.c` is the new main(): basename(argv[0]) == "gnuplot" → gnuplot, else gretl (as the
    port's plugins.py does for GIMP plug-ins). Link adds `cairo-pdf` to pkg-config libs. Root image gets an
    executable stub `/usr/bin/gnuplot` (for g_spawn's PATH search, P9).
  - `tests/gui-gnuplot.mjs` (new CI step "gnuplot inside the module (P8)", artifact `t/gui-gnuplot.png`):
    boots the page, `k.writeFile('/tmp/gw-test.gp')`, `k.run(['/usr/bin/gnuplot', …])`, waits for
    `k.onExit`, reads `/tmp/gw-test.png` with `k.readFile`, checks PNG signature, 480x320, exit 0.
- State: run **52204098970** (gui) started 2026-12-28; changing vendor/VERSIONS invalidated the deps2 cache,
  so its gui-deps job rebuilds parts 1+2 first (deps run 52204098983 runs in parallel). Not finished when the
  session ended.
- Next step: check the run:
  `gh run view 52204098970 --json jobs --jq '.jobs[]|"\(.name): \(.conclusion)"'`, then
  `gh run view 52204098970 --log-failed | grep -E "error:|FAIL|undefined symbol|missing objects" | head -40`.
  Likely failure points, in order: (1) gnuplot configure/compile in gui-deps (log: the step prints `FAIL
  gnuplot` + grep of error: lines; full log $BLD/gnuplot.log is not uploaded — add it to an artifact if
  needed); incompatible-function-pointer errors in gnuplot's terminal tables would need a patch in a new
  `patches/gnuplot/` (same rules as patches/gretl/; patches/deps/ is only for the port's own patches);
  (2) duplicate/undefined symbols at link (e.g. a gnuplot weak symbol not namespaced: wasmsym skips WEAK);
  (3) checksigs.py (gw_link) reporting mismatches in gnuplot code; (4) the test: gnuplot reading stdin/needing
  a tty, fonts, or exit not reported. If green: P8 done → P9.
- Blockers / owner needed: none.
- Found, not fixed: none new.
- Notes: 1 CI cycle started. While a deps rebuild runs, later pushes that touch VERSIONS restart it — avoid.

### 2026-12-28 — P8: gnuplot — done
- Run 52204098970: gui-deps green (gnuplot 6.0.6 objects built with cairo terminals, no patches needed); link
  failed in checksigs: `function type mismatch: gnuplot_test_command` — the prefix `gnuplot_` turned gnuplot's
  `test_command` into libgretl's `gnuplot_test_command`. Fix: prefix **`p_gnuplot__`** (the port's plug-in
  style); runtime/gw-progs.c calls `p_gnuplot____main_argc_argv`.
- State: run **52206113312** green: link OK (app.wasm 26.0 MB, was 24.5; root.img 9.6 MB); gui-callcheck 1278/
  1278, 0 mismatched, 0 unclear; main window test passes; **gnuplot test passes**: `/usr/bin/gnuplot
  /tmp/gw-test.gp` runs as a Worker on app.wasm, exit 0, pngcairo PNG 480x320 (artifact gui-compile →
  t/gui-gnuplot.png: sin/cos plot with title, key, DejaVu Sans text — fonts work).
- Next step: **P9** — gretl's GUI shows plots: gnuplot path in gretl's config (`/usr/bin/gnuplot` stub is in
  the image), g_spawn of gnuplot via the port's glib patch, and the async `g_child_watch_add` path in
  gui/gpt_control.c (or the synchronous one); check gretl's plot window.
- Blockers / owner needed: none.
- Notes: 2 CI cycles. Changing vendor/VERSIONS invalidates the deps2 cache: the first run rebuilt parts 1+2
  (about 40 min). The served site (gui-site/) was not refreshed with this build: P8 adds nothing visible yet.

### 2026-12-28 — Crash fix: GtkSourceView creation (owner report, no chunk) — done
- Report (owner, after loading arma.gdt): **Data › Dataset info** and **File › Script files › New script ›
  Gretl script** crash: "function signature mismatch at g_cclosure_marshal_VOID__PARAM ←
  g_object_dispatch_properties_changed ← g_object_new ← gtk_source_view_new_with_buffer".
- Cause: in gtksourceview itself, not gretl. GtkSourceView's init (gtksourceview.c:1364) connects
  `notify_buffer_cb(GtkSourceView *)` to "notify::buffer"; GObject calls notify handlers with (object, pspec,
  user_data), and new_with_buffer sets "buffer" during g_object_new → every GtkSourceView trapped (any gretl
  window with a script editor or source view). gtksourceview is built by us (build-gui-deps.sh), so it has
  none of the port's signature fixes, and gui-callcheck covers only gretl's gui/.
- Done: `patches/gui-deps/gtksourceview-4.8.4-callback-signatures.patch` (new dir: our own patches to the GUI
  libraries we build; patches/deps/ stays for the port's), applied in b_gtksourceview. Scan of every
  g_signal_connect* in gtksourceview/ against the signal types in GTK's class structs (from gui-callcheck's
  facts; own signals and 2 false positives checked by hand): 23 references, 19 handlers. The 5 handlers also
  used with g_signal_handlers_*_by_func (notify_buffer_cb; the search context's insert-text/delete-range
  before/after handlers, which lacked the trailing buffer argument) get their full parameter list; 14 get
  static `_cb` wrappers (completion popup: undo/redo/paste-clipboard blockers, focus-out/button-press,
  notify::buffer, row-activated, size-allocate, toggled; completion info; context engine
  notify::highlight-syntax; search context notify::style-scheme; style-scheme chooser button "destroy").
  gui.yml: `patches/gui-deps/**` added to both gui-deps cache keys and to the push paths.
- State: run **52206834450** green (gtksourceview rebuilt with the patch; wrappers present in app.wasm;
  callcheck 0/0; main window and gnuplot tests pass). The owner's served site (gui-site/) was refreshed.
  **Owner retest:** Data › Dataset info; File › Script files › New script › Gretl script.
- Not covered: a runtime test that opens these windows (P13 menu test); gtksourceview's non-signal callbacks
  (GDestroyNotify, g_idle/timeout, sort/compare functions) weren't checked; curl/gnuplot weren't either
  (gnuplot's own function pointers run fine in the P8 test, which exercises only pngcairo).
- Next step unchanged: **P9**.
- Notes: 1 CI cycle. The scan was an ad-hoc script (not committed): regex over g_signal_connect* calls, handler
  parameter counts vs. the class-struct signal types. If more gtksourceview traps show up, a proper fix is running gui-callcheck's typescan over gtksourceview's sources (proposed as part of
  P13 follow-ups).

### 2026-12-28 — Crash fix 2: gtksourceview's GResource missing (owner report, no chunk) — done
- Report (owner, build of run 52206834450): File › Script files › New script › Gretl script aborts with
  "GtkSourceView-ERROR: Error while loading the completion UI: The resource at
  /org/gnome/gtksourceview/ui/gtksourcecompletion.ui does not exist" (exit 134). (The signature trap of the
  previous entry is gone: the editor now gets as far as creating its completion.)
- Cause (confirmed): gtksourceview's only GResource bundle (gtksourceview.gresource.xml → the completion UI) is
  compiled by meson into `meson-generated_.._gtksourceview-gresources.c.o` with `--internal` (hidden symbols) and
  registered only by a constructor (`gtksourceviewresource_constructor`). Nothing references the object, so the
  static link left it out of the archive: app.wasm had no `gtksourceview_*resource*` functions and the UI's
  name only once (the path asked for, not the bundle).
- Fix (scripts/gui-link.sh): extract that member from libgtksourceview-4.a (`emar t | grep gresource`, `emar x`)
  and link it as an object: always included, constructor kept, independent of symbol names. Post-link check:
  `gtksourcecompletion.ui` must occur ≥ 2 times in app.wasm (code + bundle data), else FAIL. gui-deps-check.sh
  checks that the archive has the gresource member.
  Attempts: (1) `-Wl,--undefined=gtksourceview_gresources_get_resource` — wrong name (glib-compile-resources
  names it after the XML file: `gtksourceview_get_resource`); (2) right name — still not pulled in, module size
  unchanged (the getter is hidden; why wasm-ld didn't fetch the member wasn't investigated further);
  (3) explicit object — works.
- Other gtksourceview resources: none. It has one gresource.xml (only gtksourcecompletion.ui); language specs
  and style schemes are plain files, staged in the root image (/usr/share/gtksourceview-4, gretl's .lang and
  styles under /gretl/share/gretl/gtksourceview). The UI's types: GtkSourceCompletionInfo is registered by
  g_type_ensure in class_init; the private GtkSourceCompletionContainer is created in code and exposed to the
  builder, so no name lookup is needed. Other libraries we build (curl, gnuplot) have no GResources; gretl's
  icons are a .gresource file loaded at run time; GTK/GDK in the port register their resources explicitly.
- State: run **52209567845** green (app.wasm 25.98 MB, +5.5 KB; main window and gnuplot tests pass). The
  owner's served site (gui-site/) was refreshed. **Owner retest:** File › Script files › New script › Gretl
  script; Data › Dataset info.
- Next step unchanged: **P9**.
- Notes: 3 CI cycles (the stop rule's limit for one error: it was fixed on the third). Session total: 6 build
  cycles. A runtime test that opens the script editor belongs to P13.

### 2026-12-28 — P12: Files and persistence — done
- Owner chose P12 next (ahead of P9–P11).
- Done:
  - `web/gui/page.js` (new; adapted from the port's web/app.js; index.html rewritten around it, emscripten's
    worker script stays app.js): loader with progress; boot card; **Open from computer** + drag and drop (file
    → `~/gretl/<name>`, then an `open` request to gretl); **My files** (visible home files: download, delete,
    "Reset gretl's settings and delete all files"); toast with Download when gretl saves a file; restart
    button if gretl exits; **IndexedDB** store `gretl-web`: keeps `~/.gretl2rc`, `~/gretl/**`,
    `~/.gretl/functions/**`, other visible home files; not gretl's scratch files (`~/.gretl`, *.tmp,
    gpttmp*/gretltmp*). Writes are flushed 0.8 s after the last change and when the tab is hidden. The Mac
    Ctrl+click remap moved from index.html into page.js unchanged. `window.gretlReady` / `window.gwFlush`
    exist for the tests.
  - `runtime/gw-app.c` (new, linked by gui-link.sh): strong `gw_app_request()` (GDK's is weak, as in the
    port's GIMP patch): `open <path>` → `set_tryfile(path); open_tryfile(FALSE, TRUE)` — gretl's own drop
    handler, so data/script/session/database/function package all go by file type. No gretl patch.
  - "share/ as a read-only image": already true since G3 (root.img holds gretl's share tree, plugin data).
  - `tests/gui-files.mjs` (CI step "Files and persistence (P12)", screenshots `t/gui-files-*.png`).
  - docs/gaps.md: new section "GUI: files and persistence" (incl. that .gretl2rc is written only by
    Preferences › OK, exit_check() and path syncs; closing the tab skips the exit).
- State: run **52213464585** green: main window, gnuplot, and **P12 test pass**: a .inp via the file input
  opens gretl's script editor (windows 1 → 2; screenshot shows the script in monospace — the gtksourceview
  fixes and the fontconfig fix confirmed in a browser); a .csv brings up gretl's "Data file options" dialog
  (its normal CSV import path); My files lists both; after reload both are restored from IndexedDB (42 + 24
  bytes). The owner's served site (gui-site/) was refreshed.
- Owner check: Open from computer with a real dataset (.gdt, .csv, .xlsx), My files → Download, reload the
  tab and see the files and preferences kept.
- Next step: **P9** (plots in the GUI), then P10, P11 in ROADMAP order.
- Blockers / owner needed: none.
- Found, not fixed:
  - The script editor has no syntax highlighting (gretl.lang missing; docs/gaps.md, G3).
  - Files gretl writes outside the home folder (e.g. /tmp) are neither listed nor kept — by design.
- Notes: 1 CI cycle.

### 2026-12-28 — P9: Plots in the GUI — done
- Approach: the **synchronous path**. gretl's normal plots already call gnuplot synchronously through
  `gretl_spawn()` → `g_spawn_command_line_sync()`; only that needed a web version (no gretl GUI changes).
- Done:
  - `patches/gretl/0012-web-gnuplot-spawn.patch` (`#ifdef __EMSCRIPTEN__`, gretl_utils.c + graphing.c): a weak
    `gw_spawn_command_line_sync()`; if linked (GUI) it is used instead of glib's, else glib's (engine/console
    unchanged).
  - `runtime/gw-spawn.c` (new): parses the command line, allows only `gnuplot`, starts it as a worker with
    `gw_spawn` and a `gw_pipe`, waits for pipe EOF with `g_poll` (the JSPI-suspending call), reads the exit status
    from `/tmp/.gw-exit/<pid>` and stdout/stderr from files named in `GW_STDOUT`/`GW_STDERR`.
  - `runtime/gw-progs.c`: before gnuplot's main, stdout/stderr are reopened on those files (flushed at exit).
  - `web/gui/page.js`: wraps `kernel.exited` to write the child's exit status to `/tmp/.gw-exit/<pid>`.
  - `tests/gui-plot.mjs` (CI step "Plot in the GUI (P9)"): uploads a script with `gnuplot y x --output=display`,
    runs it with Ctrl+R, waits for the output and plot windows; screenshot `t/gui-plot.png`.
  - docs/gaps.md: new section "GUI: plots (P9)".
- State: run **52216909050** green (main window, gnuplot, P12 and **P9 tests pass**; screenshot shows gretl's
  graph window "y versus x (with least squares fit)"). Engine run **52215497513** green, harness has no new
  differences. The owner's served site (gui-site/) was refreshed.
- Also verified (P12 follow-up, run 52214978289): File › Exit writes `.gretl2rc` (2,835 bytes); a file a script
  saves (`store`) is kept; after a reload the uploaded .inp/.csv, the saved .gdt and .gretl2rc are restored.
- Owner check: load a dataset, View › Graph specified vars or a model's residual plot; in a script use
  `--output=display`.
- Next step: **P10**, in ROADMAP order.
- Blockers / owner needed: none.
- Found, not fixed:
  - The asynchronous gnuplot calls (send to gnuplot, `gnuplot_test_command`) can't work without `waitpid` (gaps.md).
  - My first test assumed a script plot shows a window. It doesn't in native gretl either: scripts run in batch
    mode. gretl also deletes `~/.gretl/gretltmp.png` after loading it, so tests must check the window, not the file.
- Notes: 4 CI cycles (1 P12 test fix, 3 P9).

### 2026-12-28 — P10: Stubs — done (menu-triggered paths checked by build only, see below)
- Done:
  - `patches/gretl/0013-web-no-foreign-programs.patch` (lib + plugins, `#ifdef __EMSCRIPTEN__`): `foreign`/`mpi`
    blocks and `execute_R_buffer()` → "... can't be run in the browser version of gretl" (E_EXTERNAL, block
    discarded); X-13ARIMA/TRAMO spawn helpers (plugin/arma_x12.c, plugin/tramo-x12a.c) → same kind of message
    (for `arima --x-13arima` gretl appends its own "Failed to execute x12arima").
  - `0014-web-gui-no-external-programs.patch` (GUI): message boxes for editor "Run" in other languages
    (`run_foreign_script`), Tools > Start GNU R (`start_R`), LaTeX (`latex_compile`), printing
    (`print_window_content`, `sourceview_print`), mail (`send_attachment`).
  - `0015-web-open-in-browser.patch` (GUI): `gretl_fork()` → `gw_open()`; manuals not installed → online URL
    `https://downloads.sourceforge.net/project/gretl/manual/<file>` (where gretl downloads them from).
  - `runtime/gw-app.c`: `gw_open()` writes `/tmp/.gw-req/<pid>-<n>` ("url\n…" or "file\n<path>");
    `web/gui/page.js` handles it in `kernel.onFile`: http(s) → `window.open`; a file → blob tab (pdf/html/png/svg/
    text) or download; if the tab is blocked, a toast with an "Open" button. `window.gwOpened` lists requests.
  - Tests: `tests/p10-foreign.inp`, `tests/p10-x13.inp` (run by `scripts/gretl-cli.sh`, engine CI);
    `tests/gui-stubs.mjs` (gui CI step "Stubs and links (P10)"). docs/gaps.md: section "External programs,
    printing, mail, links (P10)". gui.yml now also triggers on `runtime/**`.
- State: engine run **52225450047** green (both P10 scripts give the clear message, no "Failed to fork";
  harness PASS 140 / BOTH-FAIL 17 / DIFF 0 / WASM-FAIL 0 / NONDET 1). GUI run **52227319590** green: a script
  with a foreign block runs and shows its output window, nothing forks; the page handles a request file.
  gui-site/ refreshed with this build (no server was running; start one to test).
- **Not verified automatically** (compiled, linked, but no test reaches them): the menu-triggered paths —
  Help > User's guide → online manual tab, links in help texts, LaTeX/print/mail message boxes. In headless
  Chrome gretl's menus don't open (Alt+H and Down only highlight "Help"; a click on "Help" at (+543,+84) from
  the main window's corner — shadow included — highlights it too, no popup; screenshot `gui-stubs-menu.png`).
  The test reports this as "NOT VERIFIED" without failing.
- Owner check: Help > User's guide (should open the PDF from sourceforge in a new tab); File > Print in a
  script window (message box); a script with `foreign language=R … end foreign` (error in the output).
- Next step: **P11** (clipboard), in ROADMAP order.
- Blockers / owner needed: only the owner check above.
- Found, not fixed:
  - Menus don't open in headless Chrome tests (keyboard or click on the menubar), though they do for the owner
    in a real browser. P13 (menu test) needs this solved first; look at how the port's `menus.mjs` opens them.
  - dbnomics/geoplot add-on manuals still fail (add-on download needs network, G2).
- Notes: 5 CI cycles (1 engine-script `set -e` fix, 3 attempts at opening the Help menu, 1 test reshuffle).
  The x13 menu items in the GUI are already greyed out (gretl finds no x13as), so no GUI patch was needed there.

### 2026-12-28 — P11: Clipboard — done (+ P10 follow-up on the manuals, asked for by the owner)
- Done (commit 6758674, plus this log commit):
  - `runtime/gw-app.c`: wraps GDK's `_gdk_broadway_display_set_selection_owner` (link flag
    `-Wl,--wrap=...` in `scripts/gui-link.sh`, passed in LOPT because checksigs.py gets gw_link's other args;
    gw-app.c now compiled with gtk+-3.0 cflags). When CLIPBOARD gets a new owner, an idle reads it back with
    `gtk_clipboard_request_text` and writes the request `clip\n<text>` (same /tmp/.gw-req mechanism as P10).
    This catches every copy: gretl's Copy commands (gui/clipboard.c) and GTK's own Ctrl+C/Cut in text views.
  - `web/gui/page.js`: `clip` → `navigator.clipboard.writeText`; if refused, a toast with a "Copy" button;
    text starting with `{\rtf` (Copy as RTF) → toast "Download .rtf" (a page can't put RTF on the clipboard).
    Requests are now split at the first newline only (clip text has newlines). `window.gwCopied` for tests.
  - Test `tests/gui-clipboard.mjs` (gui CI step "Clipboard (P11)"): script editor, Ctrl+A, Ctrl+C → the page
    gets the text and Chrome's system clipboard holds it (read back with clipboard-read permission); RTF notice.
  - P10 follow-up: patch 0015 now has `web_manual_url()` (helpfiles.c): User's Guide, translated Command
    References, dbnomics/geoplot manuals open as PDF from gretl.sourceforge.net; English Command Reference opens
    as HTML (`gretl-help/cmdref.html`); the rest are SourceForge download-only → the page shows a notice with a
    "Download" button instead of a tab (tests/gui-stubs.mjs checks the notice). Details in docs/gaps.md.
- State: GUI run **52322532226** green, 1 CI cycle: clipboard PASS (copy reaches the system clipboard), stubs
  PASS. gui-site/ refreshed with this build. Engine run **52322532336** was still running at the end (triggered
  by the patch change; only gui/helpfiles.c changed, so no engine difference is expected). Check it with
  `gh run view 52322532336 --json conclusion`.
- Owner check: in a real browser, copy a model's output (Copy button → plain text, and selected text + Ctrl+C)
  and paste it into another program; Copy as RTF → .rtf download; Help > User's guide (PDF tab from gretl's
  website); Help > Keyboard shortcuts (download notice). Firefox/Safari may need the toast's "Copy" button.
- Next step: confirm engine run 52322532336 is green, then the next ROADMAP chunk after P11.
- Blockers / owner needed: only the owner check above.
- Found, not fixed:
  - Copying a plot as an image doesn't reach the system clipboard (image targets; could use ClipboardItem
    image/png later). Paste from outside the page into gretl doesn't work (Broadway's convert_selection is
    disabled in GTK). Both in docs/gaps.md.
  - The Codespace's sandbox (bubblewrap) can't create namespaces, so Claude Code commands ran unsandboxed.
- Notes: Broadway keeps the clipboard in-process: GTK answers requests for a local owner synchronously in
  gtk_selection_convert (gtkselection.c, before the Broadway "disabled" branch), so reading back works.
  wasm-ld supports `--wrap`; GTK isn't built with LTO. SourceForge manual URLs send `content-disposition:
  attachment` and no CORS headers; gretl.sourceforge.net/gretl-help/ has no directory listing (files found by HEAD).

### 2026-12-28 — P12b: Browser file picker — done (owner added the chunk and lifted the one-chunk rule for P12b + P13)
- Done (commits 65c45c5 … 7a0c1f4: the patch and glue in 65c45c5, test and CI fixes after it, up to the
  "P13: CI: note where…" commit):
  - `patches/gretl/0016-web-browser-file-picker.patch` (`#ifdef __EMSCRIPTEN__`, gui/fileselect.c): gtk_file_selector(),
    for every open action (`action < END_OPEN`: Open data, Script files, Append data, Open session, databases, function
    packages, markers/labels/bars, maps…) with no explicit start directory, calls `gw_pick_file()` instead of a
    GtkFileChooserDialog and passes the path to gretl's own `file_selector_process_result()`, so each dialog keeps its
    own handling (Append appends, etc.). Start directory given (an add-on's examples), folder choosers, save dialogs:
    GTK's dialog as before. gretl has no other file chooser (grep'd).
  - `runtime/gw-app.c`: `gw_pick_file()` writes the request "pick" and waits in a nested GMainLoop (as gtk_dialog_run)
    for the page's "picked <path>" / "pickcancel" (new gw_app_request verbs). A new open dialog while one is pending
    cancels the old one (for browsers without the input `cancel` event). Deviation from the brief: the answer is not the
    "open" request (gretl's drop handler, opens by file type) but "picked", so the dialog's action is kept.
  - `web/gui/page.js`: `pick()` → `input.showPicker()`; chosen file → `~/gretl/<name>` → "picked"; `cancel` event →
    "pickcancel". If showPicker throws (no user activation): a notice "gretl wants to open a file from your computer."
    with **Choose file…** (fresh click opens the picker) and ✕ (cancel); the notice stays until answered. My files
    has a new **Open** button (opens a file of gretl's home in gretl), since gretl's open dialogs now show the computer.
  - Test `tests/gui-picker.mjs` (gui CI step "Browser file picker (P12b)"), helper `tests/gui-probe.mjs`.
  - docs/gaps.md "GUI: files and persistence": open dialogs, user activation, fallback.
- State: gui run **52373767383** green. Picker test: real clicks File > Open data > User file → **the browser picker
  opens** (1.45–1.7 s after the click, including the test's menu walk: the click's user activation survives the round
  trip page → worker → gretl → page); picked .gdt becomes the dataset; Cancel → gretl responds; Script files > User
  file opens the script in an editor; dialog reached 6 s after the last click → notice; its button opens the picker.
  Engine run 52364111619 green (DIFF 0, WASM-FAIL 0; PASS 139, NATIVE-FAIL 1, i.e. one native reference run failed,
  unrelated: the patch is GUI-only). gui-site/ refreshed with this build.
- Owner check: in a real browser, File > Open data > User file (picker should open at once), pick a .gdt/.csv/.xlsx;
  File > Append data; cancel the picker and open again; Firefox/Safari may need the notice's button more often.
- Next step: P14 (see P13 entry).
- Blockers / owner needed: only the owner check.
- Found, not fixed: headless Chrome blocks completely (even screenshots) while an unintercepted file picker is open:
  tests that may reach an open dialog must intercept (`b.cancelPickers()` in gui-probe.mjs). The old P10 stubs test
  hung on exactly that (its blind click hit the script editor's Open button).
- Notes: activation window is Chrome's transient user activation (5 s); real round trip measured ≈1.5 s in CI.

### 2026-12-28 — P13: Menu test — done (no crashes found)
- Done:
  - Headless-menu problem solved: **menus do open in headless Chrome**. In P10 the click on "Help" landed on the script
    editor and output windows covering gretl's main window (screenshot gui-stubs-menu.png of run 52322532226). The port's
    menus.mjs just clicks at fixed menubar coordinates with an uncovered window. Two more traps: a tab gretl opens comes
    to the front, and a background page gets no animation frames, so the display never shows new popups and clicks fall
    through (tests close other tabs: `b.closeTabs()`); screenshots of a background tab hang.
  - `runtime/gw-test.c` (linked by gui-link.sh): a probe answering page requests "test <cmd>": `menus` (every menu
    item of every visible window with a menu bar, labels, S/I/M), `activate <path>` (gtk_menu_item_activate on an idle),
    `geom <path>` (screen position, for real clicks), `wins` (titles of visible windows), `close` (gtk_window_close on
    all but the main window), `ping`. page.js: `window.gwRequest`, answers in `window.gwTest`.
  - `tests/gui-menus.mjs` [shard count]: every sensitive main-window item (File > Exit skipped; items that change the
    dataset last), phase "nodata" and phase "data" (ramanathan/data9-7.gdt, quarterly). Per item: activate, list new
    windows, cancel any picker, close, ping; CRASH (gretl exited) / HANG (no pong) → screenshot + restart.
    CI: job `menus` in gui.yml, 4 parallel shards, runs even when another GUI test failed (site uploaded whenever the link
    succeeds); results in artifacts `gui-menus-<n>` (`gui-menus-<n>.txt`, one line per item) and the job summaries.
  - `tests/gui-stubs.mjs` part 3 rewritten: closes covering windows, opens Help with real clicks, now required.
- State: run **52373767383**: **420 activations (211 nodata, 209 data), 0 crashes, 0 hangs**, 5 with GTK criticals:
  - Tools > Preferences > General (both phases): `gtk_box_pack: assertion 'GTK_IS_WIDGET (child)' failed`
  - Add > Observation range dummy: `g_object_set_data: 'G_IS_OBJECT (object)'`, `gtk_spin_button_get_value_as_int:
    'GTK_IS_SPIN_BUTTON'` …
  - Variable > Edit attributes: `gtk_entry_set_text: 'text != NULL'`
  - Add > Index variable: `gtk_tree_store_get_path: 'iter->stamp == priv->stamp'`
  Opened nothing visible (43): mostly expected (Add > … of selected variables with none selected, Select all, Index
  variable/Time trend add silently). To check in P14: **Help > Check for updates** (no message at all; no network, G2)
  and Data > Paste from clipboard (known P11 gap: no paste from outside).
- Limits of this test (for P14): (1) The probe counts items under a greyed-out top menu as sensitive
  (gtk_widget_is_sensitive doesn't follow a submenu's attach widget), so "nodata" also activated items a user can't
  reach — a superset, harmless for crash-finding; fix: AND the parent's sensitivity in list_shell(). (2) Only the main
  window's menus; model/output windows' menus and dialogs' OK paths are not exercised (dialogs are opened and closed).
  (3) `geom` gave a bogus y (23539107) for Help > User's guide (first-level item of the Help popup) while File > Open
  data > User file worked; the stubs test then opened the manual through the probe fallback (its "clicks:" line in the
  log shows it). The real-click path is proven by gui-picker.mjs and the Help popup opening.
- Next step: **P14**: check whether the 5 criticals also occur in native gretl (run the same menu items natively, or
  read the code: preferences.c gtk_box_pack, dialogs.c range dummy, the attributes dialog); fix the probe's
  sensitivity and geom issues; extend gui-menus.mjs to a model window (e.g. OLS on data9-7 via the probe) and to
  pressing OK in dialogs with defaults. Then Help > Check for updates message.
- Blockers / owner needed: none.
- Found, not fixed: `scripts/ci-setup.sh` apt-get update once hung 10 min (run 52371557703); now with a timeout and one
  retry. The Codespace's bubblewrap sandbox still can't create namespaces (commands ran unsandboxed).
- Notes: 6 GUI CI cycles over both chunks (1 build, 4 test fixes, 1 lost to the apt hang) plus one re-trigger; the
  6-cycle limit was reached, so the geom issue was recorded instead of fixed. The token can't cancel or dispatch runs
  (HTTP 403): re-trigger by pushing a change under gui.yml's paths. Job logs are readable only after the whole run ends.

### 2026-12-28 — P14: Crash fixes, batch 1 — done
- Done:
  - P13 found no crashes; P14 traced its 5 GTK criticals (gretl sources fetched to build/gretl):
    - **Tools > Preferences (both phases)** — port bug: the Editor tab's style sampler is
      `create_sample_source()` (textbuf.c), which returns NULL when gtksourceview has no "gretl" language, and
      `gretl.lang` was missing from the root image (docs/gaps.md G3). Fixed: `scripts/gui-link.sh` builds
      gui/mklang.o, links it for Node like tests/nistcheck (`$BLD/mklang.js`), runs it and stages
      `gretl.lang` (1240 lines). The script editor now gets gretl syntax highlighting; gap closed.
    - **Add > Observation range dummy, Variable > Edit attributes, Add > Index variable** — only in phase
      "nodata", under menus that are greyed out without data: the probe's superset (P13 limit 1), not
      reachable by a user (e.g. obs_spinbox() makes no second spin button when t1 = t2 = 0). Fixed the probe:
      `list_shell()` in runtime/gw-test.c now reports an item as S only if every menu above it is sensitive.
  - Help > Check for updates did nothing (native gretl also ignores the failed request offline):
    `patches/gretl/0017-web-update-check-message.patch` (#ifdef __EMSCRIPTEN__, gui/update.c) shows the running
    version and says reloading the page gives the latest one.
- State: gui run **52389181221** all green: **266 reachable items (nodata + data), 0 WARN, 0 crashes, 0 hangs**;
  Preferences OK in both phases; Check for updates opens "gretl: information". Engine run 52389181213 (triggered
  by the patch) green.
- Next step: **P14b** (added to ROADMAP.md as the repeat P14 allows): extend tests/gui-menus.mjs to a model
  window's menus (run OLS on data9-7 through the probe, then walk that window's menu bar — `menus` already lists
  every visible window with a menu bar) and to pressing OK in dialogs with their defaults; fix `geom` for
  first-level popup items (bogus y 23539107 for Help > User's guide, P13 limit 3). Owner may instead go to P15.
- Blockers / owner needed: whether P14b runs before P15 (owner testing) or is skipped — ROADMAP has P15 after P14.
- Found, not fixed: the Codespace's bubblewrap sandbox still can't create namespaces (commands ran unsandboxed).
- Notes: 1 CI cycle. The GUI run took ~18 min last time but ~10 min now (caches warm). Menu-test results:
  `gh run download <id> -R webgretl/gretl-web -p 'gui-menus-*'`, then grep `^WARN|^CRASH|^HANG|^SUMMARY`.

### 2026-12-28 — P14b: Menu test, part 2 — stopped (CI run still going at the 10-minute limit)
- Done:
  - Probe (runtime/gw-test.c): `minibuf` (gretl's Alt-x command entry, minibuf_callback()), `entry <text>`
    (fallback for typing), `ok [<keep>]` (clicks the OK button — stock gtk-ok or "OK" — of a modal dialog, else the
    newest window except main/<keep>), `close <keep>`, `move <x> <y>` (main window); `geom` answers
    "notready <x> <y> (item WxH, screen WxH)" when the item lies off the display.
  - tests/gui-menus.mjs: phase "model" — OLS (`ols QNC const PRICE INCOME`) typed into the command entry opens
    "gretl: model 1", then every clickable item of its menus (File > Close skipped; window reopened if it goes);
    in phases "data" and "model" each dialog an item opens gets OK pressed with its defaults. Result lines gain
    `|OK in <window> => <windows then>`; results are named `main|…` / `model|…`.
  - Run **52395511715**: **327 items (64 nodata, 202 data, 61 model), 139 OK presses, 0 WARN, 0 crashes, 0 hangs**;
    the model window opened through real typing in all shards. (Only gui-stubs failed: see below.)
  - tests/gui-stubs.mjs part 3 now requires real clicks. That exposed a **real bug**: the Help popup isn't drawn
    (screenshot in run 52397156389's gui-compile artifact, t/gui-stubs-menu-click.png): items 1 px wide, ~5.2M px
    high, popup origin (-6,-5). Suspected: GDK popup placement in the port's broadway backend when the menu
    doesn't fit to the right (Help sits at x≈700 of a 1024-wide display; File at the left works). docs/gaps.md.
    The stubs test now tries as placed, then with the main window moved to the left edge (probe `move 0 40`).
  - scripts/ci-setup.sh: apt-get install with a 300 s timeout and one retry (Set up hung 10 min in run
    52398922186, the second time after 52371557703).
  - .devcontainer: libgtk-3-dev, for `gcc -fsyntax-only $(pkg-config --cflags gtk+-3.0) runtime/gw-test.c`.
- State: run **52400771724** (cycle 4 of 6; cycle 3 lost to the Set up hang) was still in gui-compile when the
  session stopped. Check: `gh run view 52400771724 -R webgretl/gretl-web --log | grep -E "real clicks|User's guide opens|FAIL"`
  and the menus artifacts (`gh run download 52400771724 -R webgretl/gretl-web -p 'gui-menus-*'`, grep `^SUMMARY|^WARN|^CRASH|^HANG`).
- Next step: read that run.
  - Help works after `move` → the right-edge theory holds: confirm in docs/gaps.md, look for the cause in the
    port's GDK broadway move_to_rect (vendor sources; GIMP port has the same GTK), and fix as a patch in
    patches/gui-deps/ or record it for the owner to report. Until fixed, consider opening gretl's main window at the
    left.
  - Help fails in both positions → not the edge; compare the Help menu with File (stock icons? item count?) using
    the "notready … (item WxH, screen WxH)" line in the clicks trace.
  Then mark P14b done (menu test part is done; only the Help popup / geom item remains).
- Blockers / owner needed: none yet; a GDK patch would be an inherited-dependency patch (owner may want it
  reported to the GIMP port — that's an outside message, needs the go-ahead).
- Found, not fixed: the Help popup bug above (user-visible: Help menu can't be opened by clicking when the window
  is near the right of the browser).
- Notes: owner lifted the one-chunk rule for P14b (same session as P14). The probe's `ok` clicks only one OK per
  item; dialogs that open a second dialog are then closed by `close`.

### 2026-12-28 — P14b: Menu test, part 2 — done (Help popup bug: root cause found, fix split off as P14c)
- Done (continuing the entry above):
  - Run 52400771724: moving the main window to the left edge did **not** help — the right-edge theory was wrong.
  - New probe diagnostics (runtime/gw-test.c): `menuinfo <menu>` (item widths, toggle sizes, images — all normal:
    Help items 72–165 px, toggle 21, icons 16×16) and `popupinfo <menu>` (allocation of an open popup, monitor).
  - **Root cause** (run 52407384562, stubs log "popup …" lines): GDK's monitor is **0×0, workarea 0×0** while the
    screen says 1024×768; every popup (File, Tools, Data, View, Help) is clamped to it (window 12×12, menu 1×1).
    The stubs test runs at 1024×768 = broadway's default screen size; upstream GTK 3.24 broadway creates the
    monitor without a size and `_gdk_broadway_screen_size_changed()` skips `gdk_monitor_set_size()` when the size
    doesn't change (gdkscreen-broadway.c:43, 98–106; gdkdisplay-broadway.c:60). The other GUI tests run at
    1280×800, where menus draw (gui-picker-menu.png). Recorded in docs/gaps.md.
  - Menu test (model window + OK presses) green twice: runs 52395511715 and 52400771724, each 327 items,
    139 OK presses, 0 WARN/CRASH/HANG.
- State: tests/gui-stubs.mjs (1024×768, real clicks required) **fails by design** until P14c — it is the regression
  test for the bug. The later gui-compile steps still run (clipboard, picker green). Run 52407384562's menus shards
  were still running at the end of the session (same test as 52400771724).
- Next step: **P14c**: patch the port's GTK broadway (patches/gui-deps/, header saying why; check how
  build-gui-deps.sh / the port apply GTK patches — the GTK build is in the port's deps, the gui-deps cache key
  must change): e.g. in gdkdisplay-broadway.c after creating the monitor,
  `gdk_monitor_set_size (display->monitor, 1024, 768)` (and physical size as in size_changed). Then gui-stubs must
  pass at 1024×768. In the same chunk, fix two comments that still blame the right edge: tests/gui-stubs.mjs header
  (part 3, "P14b: …right edge") and runtime/gw-test.c (geom doc line); the stubs retry with `move` can go.
- Blockers / owner needed: reporting the GTK bug upstream (GIMP port / GNOME GTK) is an outside message — owner's
  go-ahead. Whether P14c runs before P15.
- Found, not fixed: real users whose browser area is exactly 1024×768 can't use any menu (P14c).
- Notes: 6 GUI CI cycles used in P14b (1 lost to the Set up hang), so the GTK fix was not attempted. Job logs ARE
  readable before the whole run ends, per job: `gh api --allow-escape-sequences repos/webgretl/gretl-web/actions/jobs/<job id>/logs`
  (job id from `gh run view <run> --json jobs`); strip colour codes with `sed 's/\x1b\[[0-9;]*m//g'`.
  Codespace: libgtk-3-dev installed (.devcontainer) for `gcc -fsyntax-only $(pkg-config --cflags gtk+-3.0) runtime/gw-test.c`.

### 2026-12-29 — P14c: Popup menus at 1024×768 — stopped (fix works; menus shard 2 failed early, unexplained; CI wait limit)
- Done (commit after 306e931, "P14c: GTK broadway monitor sized at display open …"):
  - patches/gui-deps/gtk-3.24.52-broadway-monitor-size.patch: in `_gdk_broadway_display_open()`, right after the
    screen is created, `gdk_monitor_set_size()` / `gdk_monitor_set_physical_size()` from the screen size (same
    formula as `_gdk_broadway_screen_size_changed()`). Unconditional (upstream broadway bug, not Emscripten-specific).
    Applies on top of the port's patches/deps/gtk-3.24.52.patch.
  - scripts/build-gui-deps.sh `b_gtk`: applies it (idempotent) and runs the port's own `b_gtk` recipe, eval'd from
    $PORT/build-libs.sh (no copied meson options); GTK is reinstalled over the deps2 copy in the gui-deps prefix.
  - .github/workflows/gui.yml "Build GUI libraries": builds `gtk $GUI_LIBS` with the gtk tarball taken from
    DEPS2_TARBALLS (vendor/VERSIONS left unchanged on purpose, so the deps2/numeric caches stay valid).
  - tests/gui-stubs.mjs: the `move` retry is gone, the header calls it the regression test for this fix; comments in
    runtime/gw-test.c (geom) no longer blame the right edge. docs/gaps.md entry marked closed.
- State: run 52420676807: gui-deps green (gtk rebuilt in 55 s), gui-compile green, all of its GUI tests too;
  **gui-stubs at 1024×768 passes with real clicks** ("Help at 704,194 -> popups 1; User's guide at 711,304",
  online manual opened). **menus (2) failed** in its menu-test step with empty gui-menus-2.txt/.log (it broke before
  the first item: boot, browser start or "gretl not ready"); shards 0, 1, 3 were still running at the wait limit.
- Next step: `gh run view 52420676807 --json jobs -q '.jobs[]|"\(.name)=\(.conclusion)"'`. If 0/1/3 are green,
  `gh run rerun 52420676807 --failed` and check shard 2 again. If shard 2 is green, mark P14c done. If it fails again,
  first make the step show output (see "Found, not fixed"), then look at whether the GTK change is involved.
- Blockers / owner needed: reporting the broadway bug to the GIMP port / GTK is an outside message (owner's
  go-ahead); not done. P15 is [owner].
- Found, not fixed: the gui.yml menus step (`node … > gw/gui-menus.out 2>&1; s=$?; tail -5 …`) runs under
  `bash -e`, so a failing node exits the step before `tail` runs and the log shows nothing; the Summary step's
  `tail -3 gw/gui-menus.out` only goes to the job summary. Fix: `node … || s=$?` (with s=0 first).
- Notes: the sandbox (bwrap) can't start in this Codespace (no unprivileged user namespaces), so commands ran
  unsandboxed. 1 GUI CI cycle used. The gui-deps cache key changed (new patch + build script), so the first run
  rebuilt gtk, gtksourceview, curl and gnuplot (~4 min).

### 2026-12-29 — P14c: Popup menus at 1024×768 — done
- Done: read run 52420676807: gui-deps, gui-compile (gui-stubs at 1024×768 included) and menus 0/1/3 green;
  menus (2) failed 30 s into its test step with no output. `gh run rerun --failed` is still refused for the
  Codespace token ("Resource not accessible by integration"), so instead fixed the "Found, not fixed" item:
  .github/workflows/gui.yml menus step now runs `node … > gw/gui-menus.out 2>&1 || s=$?; tail -20 …; exit ${s:-0}`,
  so the output reaches the log when node fails. Commit 2147e0b; its push started run 52434135843:
  **all jobs green** (gui-deps, gui-compile, menus 0–3). The shard-2 failure didn't recur, so it looks like a
  one-off flake (boot/browser start); cause unknown.
- State: P14c done. The broadway monitor-size patch (patches/gui-deps/) holds; gui-stubs is strict at 1024×768.
- Next step: the next unblocked chunk in ROADMAP.md (P15 is [owner]: needs the owner's go-ahead).
- Blockers / owner needed: reporting the broadway 0×0-monitor bug to the GIMP port / GTK is an outside message
  (owner's go-ahead); not done.
- Found, not fixed: menus shard 2 failed once in 52420676807 with no output (pre-fix step); if a menus shard fails
  again, the log now shows the last 20 lines of gw/gui-menus.out.
- Notes: sandbox (bwrap) still can't start in this Codespace; commands ran unsandboxed. 1 GUI CI cycle used.

### 2026-12-29 — P15 [owner]: Owner testing — done
- Done: the owner tested the GUI on real workflows and reported no problems. Recorded in docs/feedback.md (new).
- State: P15 done. P16 (feedback fixes) has no items from P15.
- Next step: P16 has nothing to fix, so the owner decides whether to close it as done and move on to P17
  (P17 is ⚑ [owner]: deploying to GitHub Pages and merging dev into main need the owner's go-ahead).
- Blockers / owner needed: P16/P17 decision as above; reporting the broadway bug upstream is still pending approval.
- Found, not fixed: none.
- Notes: no CI runs this session.

### 2026-12-30 — P16 closed; P17 [owner]: preparation only — done (P17 stays open)
- Done: P16 closed at the owner's request (P15 found no problems). P17 preparation:
  - README.md: user guides (full GUI, web console), known-gaps table, licence and source section.
  - THIRD-PARTY-NOTICES.md + licenses/ (34 texts, copied from the pinned source tarballs, gretl, Emscripten 7.0.5, DejaVu).
    LICENSE was already the full GPL-3 text; unchanged.
  - upstream/gretl/: 11 patches as a `git am` series, made by scripts/upstream-patches.sh from patches/gretl/ 0001-0011;
    upstream/README.md explains them and why 0012-0017 are left out. Author is a no-reply address, because git config
    holds the owner's real address and these files are public.
  - docs/drafts/gretl-devel-message.md: draft for P18, with [OWNER ...] and [GUI ADDRESS] places to fill in.
- State: the series applies with `git am` to the pin and to upstream HEAD 22f21f9 (2026-12-28), and the patched GUI compiles and links
  natively (scripts/native-gui-check.sh; not run natively). Nothing merged, deployed or sent.
- Next step (P17, with the owner's go-ahead): settle the two licence questions below, then make pages.yml publish the GUI
  (next item), then merge dev into main.
- Blockers / owner needed:
  1. [WRONG, corrected 2026-12-30: its README states GPL-3.0-or-later, see docs/port-audit.md] The GIMP port states no licence (no file, header or README mention; the plan's "GPL-3.0-or-later" has no support in
     the port). The GUI uses its runtime; the console already online links library_gw.js and gwdl.c. Asking the port's author is an
     outside message: owner's go-ahead.
  2. gnuplot is linked into the same module as gretl, and its licence restricts modified versions in a way the GPL doesn't.
     Suggested: build gnuplot as a separate WebAssembly module (a new chunk).
- Found, not fixed: pages.yml publishes only the web console, so merging dev into main would NOT put the GUI online;
  it needs gui.yml's artifact `gui-site`, a place for each version, and LICENSE, THIRD-PARTY-NOTICES.md and licenses/ in the
  site with a link from both pages (the live console has none). A push to main that triggers the engine workflow
  deploys automatically, so merging is also deploying.
- Notes: sandbox (bwrap) still can't start here; commands ran unsandboxed. native-gui-check.sh installs its build packages with
  apt (not in .devcontainer: one-off). Latest harness (run 52420676971): PASS 140, BOTH-FAIL 17, NONDET 1, DIFF 0.

### 2026-12-30 — P8b: gnuplot as its own module — done
- Done (chunk added and approved by the owner, before the P17 deployment steps; main commit 32e32d7):
  - scripts/gui-link.sh links gnuplot's objects into gui-out/gnuplot/gnuplot.{js,wasm} (no symbol prefix any more) and
    app.wasm without them; runtime/gw-progs.c is gone. The build fails if gnuplot's authors line is in app.wasm or a
    libgretl function name in gnuplot.wasm.
  - web/gui/page.js: `kernel.run` is wrapped: gnuplot's module is fetched and compiled at its first start, then kept. A stand-in
    process holds the pid meanwhile. A failed download gives gretl exit status 127 and a message; the next plot retries.
  - patches/gui-deps/gnuplot-6.0.6-gretl-web.patch: version identification "gretl-web 1" and support contact (--version, --help,
    show version; GPVAL_VERSION/PATCHLEVEL unchanged, gretl reads them), and stdout/stderr to GW_STDOUT/GW_STDERR (formerly in
    gw-progs.c; in the patch so that no GPL glue code of ours is linked into gnuplot). The patch is offered under gnuplot's terms.
  - The site's gnuplot/ folder has the patch, README.txt (contacts, source) and Copyright.txt. THIRD-PARTY-NOTICES.md has a gnuplot
    section showing how each licence condition is met; licenses/gnuplot.txt was already identical to the release's Copyright.
  - Tests: gui-gnuplot.mjs (lazy load, failed download and retry, --version, licence files), gui-plot.mjs (module fetched for the
    plot, not before), new gui-load.mjs and CI job `load` (compares with the site of run 52434135843).
- State: gui run 52653606205 all green on the first cycle (menus: 327 items, 0 WARN/CRASH/HANG); engine run 52653606207 green, harness
  has no new differences. gzip sizes and medians of 3 runs in headless Chrome, before -> after:
  - download until gretl is up: 13.15 -> 12.65 MB; including a first plot: 13.49 -> 14.83 MB (gnuplot.wasm 2.09, gnuplot.js 0.05).
  - start at 25 Mbit/s: 4.97 -> 4.77 s; unlimited network: 0.58 -> 0.63 s (within the spread of the runs).
  - first plot at 25 Mbit/s: 0.20 -> 0.96 s, later plots 0.17 -> 0.11 s.
- Next step: P17 deployment steps, with the owner's go-ahead: GIMP port licence, pages.yml publishing gui-site (now with its
  gnuplot/ folder) plus LICENSE, notices and licenses/, then merge.
- Blockers / owner needed: [WRONG, corrected 2026-12-30: its README states GPL-3.0-or-later, see docs/port-audit.md] the GIMP port states no licence. gnuplot.wasm contains the port's runtime too, so a GPL-only answer
  would bring the gnuplot question back for that module; a permissive licence for the runtime files avoids it
  (THIRD-PARTY-NOTICES.md).
- Found, not fixed: none new.
- Notes: 1 CI cycle. The load numbers come from a CI machine: compare before/after, don't read them as a user's times. Supersedes blocker 2
  of the P17 preparation entry. The `load` job's baseline artifact expires about 2027-01-28; after that it measures only the new site.

### 2026-12-30 — Audit of the GIMP port (owner request, no chunk) — done
- Done: docs/port-audit.md: history, licence statements, every port file we use with size, purpose and which program it ends up in
  (checked in the built modules), origin comparison, replacement estimates.
- **Correction:** the port does state a licence: README.md, section "License", GPL-3.0-or-later, since its first commit. The P17 and
  P8b entries, THIRD-PARTY-NOTICES.md and the P18 draft said otherwise (the README had been read only in part). All corrected. No message to
  the port's author is needed for gretl's own modules.
- State: gretl's console and app.wasm: no licence obstacle. The gnuplot program still contains GPL code from the port (gw-pre.js, parts of
  library_gw.js, gw_poll(), ffi.c), so P8b's aim is only partly met: gretl is out, the port's runtime isn't.
- Next step: owner decides on the gnuplot module. Proposed new chunk P8c, before the P17 deployment steps: replace the port's parts in the
  gnuplot module (200-300 lines, plan in docs/port-audit.md "The gnuplot module"), in a session that does not open the port's runtime files.
- Blockers / owner needed: approval of P8c, and of a permissive licence for that new code (the project's licence is GPL-3).
- Found, not fixed: (1) our builds and our "corresponding source" depend on a one-person repository; keep a copy of the pinned commit
  before publishing the GUI. (2) The console's module replaces poll() by a call to the port's `GW` object, which the console doesn't
  have: a poll() there would raise a ReferenceError. Not seen in any test. (3) vendor/VERSIONS calls the pinned commit "the port's single
  commit"; it is the fifth (comment only; editing that file rebuilds everything, so left).
- Notes: no CI cycles, no code changed. Nobody contacted, nothing merged or deployed.

### 2026-12-30 — P8c: gnuplot module without the port's code — done
- Done (option A of docs/port-audit.md, chosen by the owner, with the MIT licence for the new code; commits 22ae50b, 74f570b, 9c46c00):
  - `web/gnuplot/gnuplot-worker.js` (MIT) runs gnuplot: one job at a time, a new instance per job; command line and copies of files in, exit
    status and changed files out. Specification: docs/notes/gnuplot-worker-spec.md.
  - `scripts/gui-link.sh` links gnuplot with plain `emcc`, the real libffi 3.8.3 and a GObject compiled against it (`b_libffi`, `b_gobject` in
    `scripts/build-gui-deps.sh`, into `$PREFIX/gnuplot-deps`). The build fails if names from the port's runtime are in the gnuplot program.
  - `web/gui/page.js` turns gretl's request into a job and writes the results back. It stays GPL, like the rest of the page.
  - `vendor/gimp-port/`: unchanged copy of the port at the pinned commit, README included; `ci-setup.sh` checks its git tree hash and the
    builds use it. Never edit it.
  - Notices, licences (libffi, worker), audit, gaps, README and the P18 draft updated; the notices' open question is gone.
- Independence: this session knew the port's code, so it wrote only the specification. A separate agent without this conversation wrote the worker and
  its test, and reports opening none of the port's files. Line comparison with the port's 7 candidate files: 0 of 89 (worker), 0 of 174 (test),
  0 of 67 (test program). Limits are in the audit. **Changes to the worker:** same procedure; don't edit it after reading the port's runtime.
- State: gui run 52662897423 all green: worker test, gnuplot, plot, files, stubs, clipboard, picker; menus 327 items, 0 WARN/CRASH/HANG. Engine
  run 52661551903 green: PASS 139, BOTH-FAIL 17, DIFF 0, WASM-FAIL 0, NONDET 1, NATIVE-FAIL 1 (run_qform_speed.inp: asserts that one method is
  faster than another; the native run lost that race; the engine is unchanged).
  - Load, medians of 3, P8b -> P8c (different runs): with a plot 14.83 -> 14.79 MB; first plot at 25 Mbit/s 0.96 -> 1.05 s, later plots
    0.11 -> 0.07 s; download to start unchanged (12.65 MB).
- Next step: P17 deployment steps, with the owner's go-ahead: pages.yml publishing gui-site plus LICENSE, notices and licenses/, then merge.
- Blockers / owner needed: go-ahead for those steps. The licence question about gnuplot is settled as far as we can; not legal advice.
- Found, not fixed: item (2) of the audit entry (the console's poll()) is still open; (1) and (3) are done.
- Notes: 3 pushes. The first menu run had 16 WARN: every plot failed once gretl had a settings file, because file contents can reach the
  page as an Int8Array and the worker takes Uint8Array or Blob; fixed in page.js, regression case in gui-gnuplot.mjs. Changing vendor/VERSIONS, deps.sh,
  ci-setup.sh or patches/deps/ rebuilds everything; an early engine run then fails because the caches aren't there yet
  (52659922638). No browser in the Codespace: the real gnuplot can be tried in Node through tests/gnuplot-worker.mjs's worker scope.
  The sandbox still can't start; commands ran unsandboxed.
