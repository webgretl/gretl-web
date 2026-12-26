# Common Emscripten flags, matching the GIMP port. Source this file: . scripts/emcc-flags.sh
EMCC_COMMON_FLAGS="-fwasm-exceptions -sSUPPORT_LONGJMP=wasm -msimd128 -Werror=incompatible-function-pointer-types"
