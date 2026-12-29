#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

BLOOD_BIN="${BLOOD:-}"
if [[ -z "$BLOOD_BIN" ]]; then
  if command -v blood >/dev/null 2>&1; then
    BLOOD_BIN="$(command -v blood)"
  elif [[ -n "${HOME:-}" && -x "${HOME}/.blood/toolchains/v0.0.25/blood" ]]; then
    BLOOD_BIN="${HOME}/.blood/toolchains/v0.0.25/blood"
  else
    echo "error: blood compiler not found. Set BLOOD=/path/to/blood or add blood to PATH." >&2
    exit 1
  fi
fi

ENTRY="${ROOT_DIR}/pkg/pharos_core/wasm_api.blood"
OUT_WASM="${SCRIPT_DIR}/pharos_core.wasm"
OPT_LEVEL="${PHAROS_WASM_OPT:-z}"
LTO_MODE="${PHAROS_WASM_LTO:-thin}"

if [[ ! -f "$ENTRY" ]]; then
  echo "error: WASM entrypoint not found at ${ENTRY}" >&2
  echo "hint: implement pkg/pharos_core/wasm_api.blood matching wasm/ABI.md before building." >&2
  exit 1
fi

echo "==> Building zero-import pharos_core.wasm"
echo "    compiler : ${BLOOD_BIN}"
echo "    entry    : ${ENTRY}"
echo "    target   : wasm32-unknown-unknown"
echo "    opt/lto  : --opt=${OPT_LEVEL} --lto=${LTO_MODE}"
echo "    output   : ${OUT_WASM}"

(
  cd "$ROOT_DIR"
  "$BLOOD_BIN" build "$ENTRY" \
    --release \
    --emit=cdylib \
    --target=wasm32-unknown-unknown \
    --opt="$OPT_LEVEL" \
    --lto="$LTO_MODE" \
    -o "$OUT_WASM"
)

if [[ "${PHAROS_WASM_OPT_PASS:-0}" == "1" ]] && command -v wasm-opt >/dev/null 2>&1; then
  echo "==> Running wasm-opt -Oz"
  wasm-opt -Oz --enable-bulk-memory --enable-sign-ext "$OUT_WASM" -o "${OUT_WASM}.opt"
  mv "${OUT_WASM}.opt" "$OUT_WASM"
fi

if [[ ! -f "$OUT_WASM" ]]; then
  echo "error: expected output artifact not produced at ${OUT_WASM}" >&2
  exit 1
fi

SIZE_BYTES="$(wc -c < "$OUT_WASM" | tr -d ' ')"
echo "==> Built ${OUT_WASM} (${SIZE_BYTES} bytes)"

if command -v node >/dev/null 2>&1; then
  echo "==> Verifying zero-import invariant and ABI exports"
  node - "$OUT_WASM" <<'NODE'
const fs = require('node:fs');

const wasmPath = process.argv[2];
const bytes = fs.readFileSync(wasmPath);
const mod = new WebAssembly.Module(bytes);
const imports = WebAssembly.Module.imports(mod);
const exportsList = WebAssembly.Module.exports(mod);

if (imports.length !== 0) {
  console.error(
    `FAIL: Expected 0 host imports, found ${imports.length}: ${imports
      .map((i) => `${i.module}.${i.name}`)
      .join(', ')}`
  );
  process.exit(1);
}

const exportNames = new Set(exportsList.map((e) => e.name));
const required = [
  'memory',
  'pharos_alloc',
  'pharos_free',
  'pharos_last_len',
  'pharos_audit_html',
  'pharos_analyze_trace',
];
const missing = required.filter((name) => !exportNames.has(name));
if (missing.length > 0) {
  console.error(`FAIL: Missing required ABI exports: ${missing.join(', ')}`);
  process.exit(1);
}

console.log(`OK: 0 imports, ${exportsList.length} exports (${exportsList.map((e) => e.name).join(', ')})`);
NODE
fi
