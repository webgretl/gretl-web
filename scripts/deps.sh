#!/bin/bash
# Fetches and builds part of the dependency stack with the GIMP port's own recipes
# (its env.sh, bin/gw-emcc wrappers and build-libs.sh), so we add only this glue.
# Usage: GW=<workdir> scripts/deps.sh <TARBALLS-var> <LIBS-var>   e.g. scripts/deps.sh DEPS1_TARBALLS DEPS1_LIBS
# Expects: $GW/port = GIMP port checkout at GIMP_PORT_COMMIT, $GW/emsdk = emsdk with
# EMSDK_VERSION installed and active, $GW/node25/node_modules/node/bin/node (see the workflow).
# Result: static libraries, headers and .pc files in $GW/prefix. Build logs: $GW/build/<lib>.log.
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
. "$ROOT/vendor/VERSIONS"
export GW=${GW:?set GW to a working directory}
PORT=$GW/port
tarballs=${!1:?unknown tarball list $1}; libs=${!2:?unknown library list $2}

[ "$(git -C "$PORT" rev-parse HEAD)" = "$GIMP_PORT_COMMIT" ] || { echo "port not at $GIMP_PORT_COMMIT"; exit 1; }
for p in "$ROOT"/patches/deps/*.patch; do   # inherited patches must stay unchanged
  cmp -s "$p" "$PORT/patches/$(basename "$p")" || { echo "patches/deps/$(basename "$p") differs from the port"; exit 1; }
done

# The port's repository stores its scripts and compiler wrappers without the execute bit.
chmod +x "$PORT"/*.sh "$PORT"/bin/*

mkdir -p "$GW"/{dl,src,prefix/include,prefix/lib/pkgconfig,prefix/share/pkgconfig}
cd "$GW/dl"
for f in $tarballs; do
  url=$(awk -v f="$f" '($2==f) || ($2=="" && $1 ~ "/" f "$") {print $1; exit}' "$PORT/sources.txt")
  [ -n "$url" ] || { echo "$f not in the port's sources.txt"; exit 1; }
  [ -f "$f" ] || curl -fsSL --retry 3 -o "$f" "$url"
  grep "  $f\$" "$PORT/sources.sha256" | sha256sum -c --quiet
  n=$(tar tf "$f" | sed -n '1{s,^\./,,;s,/.*,,;p}')
  [ -d "$GW/src/$n" ] && continue
  rm -rf "$GW/src/.new"; mkdir "$GW/src/.new"; tar xf "$f" -C "$GW/src/.new"
  if [ -f "$ROOT/patches/deps/$n.patch" ]; then patch -d "$GW/src/.new/$n" -p1 -s < "$ROOT/patches/deps/$n.patch"; fi
  mv "$GW/src/.new/$n" "$GW/src/$n"
done
rm -rf "$GW/src/.new"
cp "$PORT"/shims/{gw-sse.h,qoi.h} "$PORT/runtime/gwrt.h" "$GW/prefix/include/"   # as the port's fetch.sh does

J=${J:-$(nproc)} "$PORT/build-libs.sh" $libs
