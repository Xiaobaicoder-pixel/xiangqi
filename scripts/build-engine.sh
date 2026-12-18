#!/usr/bin/env bash
# Build single-threaded Pikafish for the browser.
# No -pthread, no SharedArrayBuffer, no COOP/COEP.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
COMMIT="f1b2208ba7fb92f72d5e36f40e17ccf1187fbde0"
SRC="${PIKAFISH_SRC:-$ROOT/.pikafish-src}"
OUT="$ROOT/public/engine"
JOBS="${JOBS:-$(nproc)}"

if [[ ! -d "$SRC/.git" ]]; then
  git clone --depth 1 https://github.com/official-pikafish/Pikafish.git "$SRC"
fi

cd "$SRC"
if ! git cat-file -e "$COMMIT^{commit}" 2>/dev/null; then
  git fetch --depth 1 origin "$COMMIT"
fi
git checkout --force "$COMMIT"
git apply --check "$ROOT/scripts/single-thread.patch"
git apply "$ROOT/scripts/single-thread.patch"
cp "$ROOT/scripts/wasm_api.cpp" src/wasm_api.cpp

if [[ -f /tmp/emsdk/emsdk_env.sh ]]; then
  # shellcheck disable=SC1091
  source /tmp/emsdk/emsdk_env.sh
fi

if ! command -v em++ >/dev/null 2>&1; then
  echo "em++ not found. Install Emscripten 3.1.74 and source emsdk_env.sh." >&2
  exit 1
fi

mkdir -p "$OUT"
rm -rf "$SRC/src/build-wasm"
mkdir -p "$SRC/src/build-wasm"
cd "$SRC/src"

mapfile -t SOURCES < <(find . -name '*.cpp' -not -path './universal/*' -not -name 'main.cpp' | sort)

CXXFLAGS=(
  -std=c++17
  -O3
  -fno-exceptions
  -funroll-loops
  -fno-stack-protector
  -DNDEBUG
  -DIS_64BIT
  -DPIKAFISH_SINGLE_THREAD
  -DNO_PREFETCH
  -DUSE_SSE2
  -DUSE_SSSE3
  -DUSE_SSE41
  -DUSE_POPCNT
  -DUSE_SLOPPY_ATOMICS
  -msimd128
  -msse2
  -mssse3
  -msse4.1
)

echo "Compiling ${#SOURCES[@]} files with $JOBS jobs"
# Flags have no spaces. Export them so the parallel workers see the same command.
export PIKA_CXXFLAGS="${CXXFLAGS[*]}"
compile_one() {
  local src="$1"
  local obj="build-wasm/$(basename "$src" .cpp).o"
  # shellcheck disable=SC2086
  em++ $PIKA_CXXFLAGS -c "$src" -o "$obj"
}
export -f compile_one
printf '%s\0' "${SOURCES[@]}" | xargs -0 -P "$JOBS" -n1 bash -c 'compile_one "$1"' _

em++ "${CXXFLAGS[@]}" build-wasm/*.o -o "$OUT/pikafish.js" \
  -sMODULARIZE=1 \
  -sEXPORT_ES6=1 \
  -sEXPORT_NAME=createPikafish \
  -sENVIRONMENT=web,worker,node \
  -sINVOKE_RUN=0 \
  -sEXIT_RUNTIME=0 \
  -sFORCE_FILESYSTEM=1 \
  -sALLOW_MEMORY_GROWTH=1 \
  -sINITIAL_MEMORY=67108864 \
  -sSTACK_SIZE=8388608 \
  -sEXPORTED_FUNCTIONS='["_pikafish_initialize","_pikafish_command","_malloc","_free"]' \
  -sEXPORTED_RUNTIME_METHODS='["FS","ccall","UTF8ToString"]'

echo "Wrote $OUT/pikafish.js and $OUT/pikafish.wasm"
if grep -q SharedArrayBuffer "$OUT/pikafish.js"; then
  echo "ERROR: glue references SharedArrayBuffer" >&2
  exit 1
fi
echo "No SharedArrayBuffer in the glue."
