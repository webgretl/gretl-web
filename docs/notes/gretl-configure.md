# Configuring gretl for emscripten (chunk E2)

Script: `scripts/gretl-configure.sh`, run by CI workflow `engine.yml` (job `libgretl`). First passing
run: 52024334525 (commit 11ec1ee). Artifact `gretl-configure`: config.log, config.h, configure.out.
**No gretl patches were needed** (`patches/gretl/` is empty; the script applies any `*.patch` there).

## How it runs
- Prefix = deps1 prefix (glib, libxml2, zlib, pcre2, json-glib, libffi shim) + numeric prefix (OpenBLAS,
  fftw3, gmp, mpfr), restored from deps.yml's caches with the same keys (`fail-on-cache-miss`), so
  deps.yml must have run on the current files first. Editing engine.yml/E scripts doesn't rebuild them.
- gretl's repo ships `configure` (and `tools/config.sub` 2021-12-25, which knows `wasm32-unknown-emscripten`),
  so no autoreconf.
- Environment: the port's `env.sh` (CFLAGS `-O2 -msimd128 -fwasm-exceptions -sSUPPORT_LONGJMP=wasm -w`,
  PKG_CONFIG_LIBDIR = prefix), `CC=$PORT/bin/gw-emcc CXX=gw-em++ AR=emar RANLIB=emranlib NM=emnm
  STRIP=true HOSTCC=gcc`. The port's wrappers lack the execute bit in git: `chmod +x` first
  (first run failed with "C compiler cannot create executables" / Permission denied).

## Options
```
--host=wasm32-unknown-emscripten --build=x86_64-pc-linux-gnu --prefix=/gretl
--disable-shared --enable-static
--disable-gui --disable-www --disable-openmp --without-mpi --without-odbc --without-libR   (roadmap)
--disable-build-addons      (addons are built by running gretlcli; revisit after E5)
--disable-build-doc --disable-build-editor --disable-xdg --disable-xdg-utils --disable-gnuplot-checks
LAPACK_LIBS=-lopenblas
```

## Results (configure.out / config.h)
- Cross mode: the LAPACK, GMP and MPFR run-tests are skipped ("cross compiling; assumed OK").
  LAPACK was verified separately in E1b; config.h has `HAVE_GMP 1`, `HAVE_ZLIB 1`.
- Found: FFTW, GLIB, JSON_GLIB, XML (libxml2), zlib, dlopen, vasprintf, posix_memalign, fenv.h.
  Not found / off: libgsf (optional), readline, SSE2/AVX/OpenMP, curl (www disabled), pdflatex.
- C standard chosen: `-std=gnu23`. libtool: static only ("shared libraries... no").
- NLS is on: gettext from emscripten's libc (`libintl.h`), which only returns the message id.
  Fine for now; consider `--disable-nls` if it causes trouble or size.
- `dlopen` is detected: gretl's plugin loading will compile, but E4 must replace it with a static table.

## Readline (matters from E5, not for libgretl)
configure reports readline missing and, because its closing advice chain stops at the first missing
item, prints "Please install libreadline..." **instead of its configuration summary** (exit status 0,
all Makefiles written). `cli/gretlcli.c` includes `<readline/readline.h>` unconditionally and calls
`rl_gets`/`initialize_readline` (from `cli/complete.c`, only built when `have_readline=yes`).
For gretlcli (E5) choose one of: build GNU readline (+ncurses) for wasm; or a tiny stub readline
(header + `readline()` returning NULL) passed via configure's `CROSS_READLINE_LIBS`/`READLINE_CFLAGS`;
or an `#ifdef __EMSCRIPTEN__` patch in gretlcli.c. Batch mode (`-b`) never calls readline.
