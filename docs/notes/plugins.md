# gretl plugins in the WebAssembly build (chunk E4)

Script: `scripts/gretl-plugins.sh` (engine.yml step "Plugins"). First passing run: 52038508493.

## Mechanism (the GIMP port's, unchanged)
- gretl opens a plugin as `gretl_plugin_path() + "<name>.so"` with `dlopen` and finds functions with
  `dlsym` (`lib/src/plugins.c`: `get_plugin_handle_by_index`, `get_function_address`).
- `$PORT/tools/mkmodules.py <workdir> modtab.c '.*' <name>.so=<objs>...` renames each plugin's global
  symbols to `gwm_<name>_so__<sym>` (via `wasmsym.py`; equal names in different plugins can't clash) and
  writes `modtab.c`: module `<name>.so` → all its global functions, with prototypes taken from the wasm
  types (so the table itself can't have signature mismatches).
- `$PORT/runtime/gwdl.c` defines `dlopen` (matches the base name), `dlsym`, `dlclose` over that table;
  unknown modules give the dlerror "<path>: not linked into this program".
- libtool names the static plugin archives `plugin/.libs/lib<name>.a`; their members are extracted with
  `emar x` because `wasmsym.py` reads objects, not archives.

## Output (`$GW/gretl-out`, for E5)
`libgretl-1.0.a`, `libgretlplugins.a` (63 namespaced objects), `modtab.o`, `gwdl.o`. Link `modtab.o` and
`gwdl.o` as plain objects: gwdl.c has a *weak* empty `gw_modules`, so modtab.o inside an archive would
never be pulled in. Also needed on the link line: `-sALLOW_TABLE_GROWTH=1 --js-library
$PORT/runtime/library_gw.js` (supplies `gw_ffi_caller` for the port's libffi shim, used by glib/gobject),
`-lc++ -lc++abi` (svm plugin is C++), plus the usual deps (see `scripts/gretl-plugins.sh`).

## Coverage
- Built: the 42 plugins this configuration builds (`PLUGINS` in plugin/Makefile, incl. json_get, mp_ols,
  gretlzip, svm, lpsolve, regls, geoplot).
- Not built: the 9 GUI-dependent plugins (excel_import, xlsx_import, gnumeric_import, ods_import, pca,
  leverage, progress_bar, mailer, tramo-x12a) — plugin/Makefile adds them only with the GUI (G2). Note:
  spreadsheet import from scripts needs them, so gretlcli/console (E5/E8) can't open xls/xlsx/ods/gnumeric
  until then (docs/gaps.md).
- Smoke test (`tests/plugins-smoke.c`): each function in libgretl's plugin table (99 after the
  preprocessor; `mp_vector_ln` is under `HAVE_MPFR`, which gretl's configure never defines — native
  too) must be found exactly when a built plugin defines it. 83 found, 0 unexpected.
  `regls_xv_mpi` is compiled only with MPI (native gretl --without-mpi behaves the same).
