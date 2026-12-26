# gretl-web

[gretl](https://gretl.sourceforge.net/) (Gnu Regression, Econometrics and Time-series Library)
compiled to WebAssembly so it runs in the browser. Every calculation uses gretl's own source code;
this project adds only glue code. The GUI is gretl's real GTK 3 interface, built on the GTK stack
of the unofficial GIMP WebAssembly port ([wangyenshu/gimp-web](https://github.com/wangyenshu/gimp-web)).

**Status:** early setup, nothing runs yet. See [`ROADMAP.md`](ROADMAP.md) and [`PROGRESS.md`](PROGRESS.md).

## Layout

| Folder | Contents |
|---|---|
| `scripts/` | fetch and build scripts |
| `patches/gretl/` | our small `#ifdef __EMSCRIPTEN__` patches to gretl |
| `patches/deps/` | patches inherited unchanged from the GIMP port |
| `runtime/` | browser glue code (C and JS) |
| `web/` | the static site (GitHub Pages) |
| `tests/` | Node/headless-browser tests and the native-vs-wasm harness |
| `docs/` | the plan (`gretl-web-plan.md`), `gaps.md`, investigation notes |
| `vendor/` | `VERSIONS` — pinned gretl, GIMP-port, Emscripten and library versions |
| `.github/` | CI workflows (heavy builds run in GitHub Actions) |

## License

GPL-3.0, like gretl. See [`LICENSE`](LICENSE).
