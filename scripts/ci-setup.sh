#!/bin/bash
# CI setup for scripts/deps.sh: emsdk (if not restored from cache), the GIMP port checkout
# at $GW/port, and the port's build tools. Usage: GW=<workdir> scripts/ci-setup.sh
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
. "$ROOT/vendor/VERSIONS"
: "${GW:?}"
if [ ! -x ~/emsdk/emsdk ]; then
  git clone -q --depth 1 --branch "$EMSDK_VERSION" https://github.com/emscripten-core/emsdk ~/emsdk
  ~/emsdk/emsdk install "$EMSDK_VERSION" > /dev/null
  ~/emsdk/emsdk activate "$EMSDK_VERSION" > /dev/null
fi
mkdir -p "$GW"; ln -sfn ~/emsdk "$GW/emsdk"
git init -q "$GW/port"
git -C "$GW/port" fetch -q --depth 1 "$GIMP_PORT_REPO" "$GIMP_PORT_COMMIT"
git -C "$GW/port" checkout -q FETCH_HEAD
timeout 180 sudo apt-get update -qq > /dev/null || timeout 180 sudo apt-get update -qq > /dev/null   # a hung mirror stalled this for 10 min once (run 52371557703)
# the Set up step hung 10 min again in run 52398922186 (no output): install with a timeout, one retry
for try in 1 2; do
  timeout 300 xargs sudo apt-get install -qq -y --no-install-recommends < "$GW/port/packages.txt" > "$GW/apt.log" 2>&1 && break
  echo "apt-get install failed or timed out (try $try)"; tail -5 "$GW/apt.log"; [ $try = 2 ] && exit 1
done
python3 -m pip install -q --break-system-packages "meson>=$MESON_MIN_VERSION"
npm install -s --prefix "$GW/node25" "node@$NODE_BUILD_VERSION" "puppeteer-core@$PUPPETEER_CORE_VERSION"
echo "meson $(meson --version), node $("$GW/node25/node_modules/node/bin/node" --version), emcc $EMSDK_VERSION"
