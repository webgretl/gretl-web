# vendor/

`VERSIONS` pins every upstream (gretl, GIMP port, Emscripten, libraries). Fetched sources go in `vendor/src/` (git-ignored).

`gimp-port/` is the exception to "sources are never committed" (owner's request, 2026-12-30, P8c): an unchanged copy of
<https://github.com/wangyenshu/gimp-web> by wangyenshu at the commit in `VERSIONS`, so that our builds, and the source we must offer
under the GPL, don't depend on that repository staying online. Its licence is stated in `gimp-port/README.md`, section "License":
GPL-3.0-or-later, and for each patch the licence of the file it modifies. Don't edit it: `scripts/ci-setup.sh` compares it with
`GIMP_PORT_TREE`, git's hash of the original's contents.
