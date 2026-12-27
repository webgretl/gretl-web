# Web console (chunk E8)

## Pieces
- `runtime/web_session.c` — `#include`s `cli/gretlcli.c` with `main` renamed, so command loop, `run`, error
  handling and printed output are gretlcli's. Exports `gw_init()` (main()'s setup incl. `cli_read_rc()`, which
  sets gretl's paths — without it `open data4-1` fails and the workdir is empty), `gw_run(path)` (= `run path`
  in batch mode, returns gretl's error code instead of exiting; clears leftover loop/if state and
  `s->runfile` first), `gw_workdir()`. Compiled by gretl's `cli/Makefile` (same flags as gretlcli.o).
- `runtime/web-env.js` (pre-js): HOME=/home/user, GRETL_WORKDIR=/home/user/gretl/.
- `scripts/gretl-web.sh` — stages `make -C share install DESTDIR=… HOSTCC=gcc` (bcih/mkbin is a host tool) plus
  PLUGIN_DATA (9 files) at the installed paths under the prefix `/gretl`, so no GRETL_HOME is needed;
  links `gretl-web.{js,wasm,data}` (MODULARIZE, `createGretl`, ENVIRONMENT=web,worker,node, `--no-entry`,
  `--preload-file`); copies `web/console/*`; runs `tests/web-session.cjs` in Node.
  Sizes (run 52054582865): wasm 6.2 MB, data 5.0 MB (share 5.5 MB), js 125 kB.
- `web/console/` — `worker.js` (loads the module; messages run/upload/download/delete; stdout/stderr are
  forwarded line by line while a script runs — postMessage from a busy worker still reaches the page),
  `app.js` + `index.html` (editor with Ctrl+Enter, one-line console with history, output, file list with
  download/delete, upload, Stop = terminate + restart worker). No JSPI, no COOP/COEP needed.
- Tests: `tests/web-session.cjs` (Node; needs `locateFile` so the `.data` file is found next to the module),
  `tests/web-browser.mjs` (puppeteer-core from `$GW/node25`, the runner's /usr/bin/google-chrome; the page
  exposes `body[data-state]` = ready/running/done and `data-rc` for tests; screenshot in artifact `libgretl`
  at `t/web-console.png`). The site itself is artifact `web-console` (serve the folder with any static server,
  e.g. `python3 -m http.server`; opening index.html as file:// doesn't work for workers).

## Pitfalls met
- Emscripten's Node loader opens the preloaded `.data` relative to the cwd unless `locateFile` is given.
- `print r` prints 8 digits (0.82052187), the `scalar` echo 6 (0.820522) — match both in tests.
