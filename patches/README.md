# patches/

- `gretl/` — our patches to gretl: small, upstreamable `#ifdef __EMSCRIPTEN__` blocks, one topic per file, each with a header saying why.
- `deps/` — patches taken unchanged from the GIMP port; the source commit is recorded in `vendor/VERSIONS`.
- `gui-deps/` — our patches to GTK and gtksourceview (applied by `scripts/build-gui-deps.sh`).

The gretl patches proposed upstream are packaged in `upstream/` by `scripts/upstream-patches.sh`.
