# `@pharos/wasm`

Zero-import WebAssembly core for **Pharos** — Google Lighthouse v12/13 auditing, Chrome Trace analysis + Lantern simulation, HTML report rendering, SARIF 2.1.0 generation, and regression diffing compiled directly from `pkg/pharos_core` (`caps: []`).

- **Zero host imports:** `WebAssembly.instantiate(module, {})` — runs in Node.js, Deno, Bun, browsers, and Cloudflare Workers without WASI or JS glue.
- **Zero runtime dependencies.**
- **Explicit linear-memory ABI:** documented byte-for-byte in [ABI.md](./ABI.md).

## Usage

```js
import {
  init,
  auditHtml,
  analyzeTrace,
  renderHtmlReport,
  renderSarif,
  compareReports,
} from '@pharos/wasm';

await init(); // or await init(wasmUint8Array)

const lhrJson = auditHtml('<!doctype html><html lang="en"><head><title>Hi</title></head><body><h1>Hello</h1></body></html>', 'https://example.com', 'mobile');
const htmlReport = renderHtmlReport(lhrJson);
const sarifJson = renderSarif(lhrJson);

const traceLhrJson = analyzeTrace(chromeTraceJson, 'mobile');
const diffJson = compareReports(baselineLhrJson, lhrJson);
```

## Building `pharos_core.wasm`

```bash
./build.sh
# or: npm run build
```

The build script compiles `pkg/pharos_core/wasm_api.blood` for `wasm32-unknown-unknown` and verifies that the resulting binary has **0 imports** and all required ABI exports.
