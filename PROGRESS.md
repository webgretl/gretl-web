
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
