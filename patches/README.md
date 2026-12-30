# patches/

- `gretl/` — our patches to gretl: small, upstreamable `#ifdef __EMSCRIPTEN__` blocks, one topic per file, each with a header saying why.
- `deps/` — patches taken unchanged from the GIMP port; the source commit is recorded in `vendor/VERSIONS`.
- `gui-deps/` — our patches to GTK, gtksourceview and gnuplot (the last one under gnuplot's own licence) (applied by `scripts/build-gui-deps.sh`).

The gretl patches proposed upstream are packaged in `upstream/` by `scripts/upstream-patches.sh`.
