# Known gaps and behaviour differences (WebAssembly vs native gretl)

Each entry: what differs, why, where it is set, and how it could be closed.

## Floating-point exceptions (E3)
- **Differs:** after a math operation sets `errno`, native gretl (with `fenv.h`) treats *pure underflow* as a
  warning ("calculation underflow") and only invalid/divide-by-zero/overflow as an error (E_DATA). On wasm
  every such case is an error (E_DATA).
- **Why:** WebAssembly has no floating-point exception flags; emscripten's `fetestexcept` always returns 0
  and `FE_INVALID` etc. are not defined. Using it would make gretl treat *every* math error as harmless
  underflow. gretl's own fallback for systems without `fenv.h` (`lib/src/gretl_matrix.c`, `math_err_check`)
  is the conservative choice.
- **Where:** `ac_cv_header_fenv_h=no` in `scripts/gretl-configure.sh`.
- **Closing it:** would need gretl to classify the result values (inf/nan/denormal) instead of FP flags.
  Watch for test differences involving underflow in E6/E7.

## GUI-dependent plugins not in the engine build (E4)
- **Differs:** excel_import, xlsx_import, gnumeric_import, ods_import, pca, leverage, progress_bar, mailer,
  tramo-x12a are not built with `--disable-gui`, so the console/CLI builds can't import xls/xlsx/ods/gnumeric
  files or use these functions ("Couldn't load plugin function").
- **Why:** gretl's plugin/Makefile adds them only with the GUI (they include GTK).
- **Closing it:** build them in G2 against the port's GTK; for a GUI-less console, a patch could build the
  spreadsheet importers without their GTK dialogs.

## MPI (E2/E4)
- `--without-mpi`: `regls_xv_mpi` and gretl's MPI features are absent, as in any native --without-mpi build.

## gretlcli: no line editing (E5)
- **Differs:** interactive gretlcli in Node reads plain lines (no history, editing or completion).
  Batch mode (`-b`) is unaffected.
- **Why/where:** GNU readline isn't built; `runtime/readline-stub/` supplies the few symbols
  `cli/gretlcli.c` uses. The browser console (E8) doesn't use gretlcli's input loop anyway.

## BLAS detection at start-up (E5)
- **Differs:** `libgretl_init` runs `ldd <prefix>/lib/libgretl-1.0.so` (lib/src/gretl_utils.c) to detect the
  BLAS variant; wasm can't spawn processes, so it prints "Failed to fork (Function not implemented)" on
  stderr and the variant stays unknown (OpenBLAS natively). Results are unaffected; `$sysinfo`/threading
  info may differ. Possible fix: a small `#ifdef __EMSCRIPTEN__` patch reporting OpenBLAS without `ldd`.
