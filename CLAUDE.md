# gretl-web — rules for every working session

This repository ports gretl (econometrics software, GPL-3) to the browser as WebAssembly.
All calculations use gretl's own source code. We add only glue code and keep it as small as
possible. The GUI is gretl's real GTK 3 interface, built on the GTK stack of the unofficial
GIMP WebAssembly port (github.com/wangyenshu/gimp-web). See `ROADMAP.md` for the plan and
`PROGRESS.md` for where things stand.

## Where the work happens

- **Sessions** run in Claude Code inside a **GitHub Codespace** of `github.com/webgretl/gretl-web`
  (Ubuntu, opened from the owner's browser). git and `gh` are already signed in there.
  Install tools with `apt`/`npm`/`pip` when a chunk needs them, and record them in
  `.devcontainer/` so a new Codespace gets them automatically.
- **Codespace budget:** the free quota is 120 core-hours a month (60 hours on a 2-core machine).
  Don't keep it busy with long builds. Stop the Codespace when a session ends.
- **Heavy builds** (the dependency stack, GTK, gretl) run in **GitHub Actions on Ubuntu**, which
  is free and unlimited for this public repository. Start them with `gh workflow run`, then read
  results with `gh run view --log-failed` or the job summary. Never print full logs.
- **Codespace work:** editing, small test compiles, Node and headless-browser tests.
- Only one Codespace works on the project at a time. Always `git pull` at the start of a session.

## The budget principle

The owner shares one weekly Claude allowance between this project and other work, and wants
this project to use no more than about half of it. You cannot see the allowance, so you keep
to the budget through how you work:

**One chunk per session.** A chunk is one entry in `ROADMAP.md`, sized to fit one session.
Never start a second chunk in the same session, even if the first finishes early. Use the
time left to leave better notes.

## Session protocol

### 1. Start (keep it short)
1. Read this file, the **last entry** of `PROGRESS.md`, and the current chunk in `ROADMAP.md`.
   Don't re-read the whole repository or old log entries unless the chunk needs them.
2. Say in one or two sentences which chunk you're doing and what "done" means for it.
   - In an interactive session, start right away unless the chunk is marked **[owner]**.
   - In a scheduled session, take the next unblocked chunk without an **[owner]** mark.
     If there is none, write a short note in `PROGRESS.md` and stop.

### 2. Work
- Work only on the chosen chunk. If you find other problems, note them in `PROGRESS.md`
  under "Found, not fixed" instead of fixing them.
- **Stop rules.** Stop the chunk, record the state and propose a next step if:
  - the same build or test error survives **3 fix attempts**, or
  - you've done **6 full build-and-test cycles** in this session, or
  - the chunk turns out to be clearly bigger than one session. In that case, propose a
    split into smaller chunks in `ROADMAP.md`.
- **Token economy.** These rules matter most for staying in budget:
  - Send build and test output to a log file. Read only what you need: the last 40–60
    lines, or `grep` for `error:`, `undefined symbol`, `FAIL`, and so on. Never print a
    whole build log.
  - Don't print large source files. Read the relevant line ranges.
  - Run long builds in GitHub Actions (CI), not in the session, whenever the chunk allows.
    Check the result afterwards by reading the job summary or the end of the log.
  - Never wait on a CI run longer than about 10 minutes. If it is still running, record the
    run ID and the exact command to check it in `PROGRESS.md`, end the session, and let the
    next session check the result.
  - Don't repeat investigations recorded in `PROGRESS.md` or `docs/notes/`. Trust and
    reuse them.
  - Prefer one well-chosen web search to several speculative ones.

### 3. End (always, even when stopping early)
1. Add an entry to `PROGRESS.md` using the template there: what was done, current state,
   blockers, the exact next step, and anything the next session must know. A future
   session that has never seen this conversation must be able to continue from it alone.
2. Update the chunk's status in `ROADMAP.md`: `todo` / `doing` / `done` / `blocked` / `split`.
3. Commit with a message starting with the chunk ID, e.g. `E3: libgretl compiles`.
   Push to the work branch `dev`.
4. Give the owner a report of at most five lines: done, not done, next chunk, and whether
   anything needs them.

## What needs the owner's go-ahead

Ask first, and don't treat a schedule as permission, for:
- merging `dev` into `main`, or deploying to GitHub Pages,
- any message to the gretl developers or anyone else outside this repository,
- changing the license, the pinned gretl or GIMP-port versions, or the roadmap's order,
  *Exception:* until chunk E3 is done, you may bump the gretl pin to the latest upstream commit
  without asking. Record each bump in `PROGRESS.md` (old and new commit, reason).
- installing anything that needs a new network domain or account,
- chunks marked **[owner]** in `ROADMAP.md`.

Pushing to `dev` within a chunk is allowed without asking.

## Technical ground rules

- **Calculations:** never reimplement a calculation. Everything numeric goes through
  libgretl. If something can't be done that way, stub it and record that in `docs/gaps.md`.
- **Patches to gretl:** keep them in `patches/gretl/` as small, upstreamable `#ifdef __EMSCRIPTEN__` blocks,
  one topic per patch file, each with a short header saying why it's needed.
  *Exception (owner, 2026-12-27):* callback signature fixes (handlers given their full parameter list, or
  `_cb` wrappers) are plain, unconditional patches without `#ifdef __EMSCRIPTEN__`, since they are correct C
  on every platform. Still one topic per patch file.
- **Inherited patches:** patches taken from the GIMP port go in `patches/deps/` unchanged,
  with the port commit they came from recorded in `vendor/VERSIONS`.
- **Pinned versions:** gretl, the GIMP port, Emscripten (7.0.5, matching the port) and
  every library are pinned in `vendor/VERSIONS`. Sources are fetched by script, never
  committed.
- **Compiler flags:** match the GIMP port: `-fwasm-exceptions -sSUPPORT_LONGJMP=wasm -msimd128`,
  static libraries, and errors on incompatible function pointers.
- **Function-pointer signatures:** fix mismatches by giving callbacks the full parameter
  list (name extra ones `unused`) or adding `_cb` wrappers, as the GIMP port does.
  Never link with `EMULATE_FUNCTION_POINTER_CASTS`.
- **Numerical correctness:** the engine is checked against native gretl with the test
  harness from chunk E6. A chunk that touches the engine isn't done until the harness
  shows no new differences.
- **Data:** the code and public sample data only. Never commit or upload personal,
  confidential or PHI data, even for testing.
- **Upstream gretl's own CLAUDE.md/AGENTS.md** (inside the fetched gretl sources) describe
  gretl's code. Use them as reference for gretl internals; this file governs how work is
  done in this project.
