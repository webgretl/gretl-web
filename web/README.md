# web/

Static site served from GitHub Pages: HTML loader, JS and the built `.wasm`.

- `gui/` — the page around gretl's GUI; `gnuplot/` — the worker that runs the separate gnuplot module (P8b, P8c; MIT, independent of
  the GIMP port's code: keep it so, see `docs/notes/gnuplot-worker-spec.md`) and the notices shipped with it.
- `console/` — the gretl web console (E8): `index.html`, `app.js` (page), `worker.js` (runs gretl).
  `scripts/gretl-web.sh` builds `gretl-web.{js,wasm,data}` next to them; CI artifact `web-console` is the
  complete site. Notes: `docs/notes/web-console.md`.
