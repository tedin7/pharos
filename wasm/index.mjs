/**
 * @pharos/wasm — Zero-import WebAssembly wrapper for Pharos (`pharos_core.wasm`).
 *
 * Invariants:
 * - Zero runtime dependencies.
 * - Zero WASM host imports: `WebAssembly.instantiate(module, {})`.
 * - Uses Blood's safe `[u8]` / `mut [u8]` buffer ABI (`blood_alloc`, `blood_free`, `pharos_*_into`).
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: false });

export const FORM_FACTOR = Object.freeze({
  mobile: 0,
  desktop: 1,
});

export class PharosWasmError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = 'PharosWasmError';
    this.code = code;
  }
}

let runtime = { state: 'uninitialized' };

const REQUIRED_EXPORTS = [
  'blood_alloc',
  'blood_free',
  'pharos_audit_html_into',
  'pharos_analyze_trace_into',
];

function encodeFormFactor(formFactor = 'mobile') {
  if (formFactor === 'mobile') return FORM_FACTOR.mobile;
  if (formFactor === 'desktop') return FORM_FACTOR.desktop;
  throw new PharosWasmError(
    'INVALID_FORM_FACTOR',
    `Invalid formFactor "${String(formFactor)}". Expected "mobile" or "desktop".`
  );
}

function normalizeJsonString(value, name) {
  if (typeof value === 'string') return value;
  if (value !== null && typeof value === 'object') return JSON.stringify(value);
  throw new TypeError(`${name} must be a JSON string or object.`);
}

async function compileWasmSource(source) {
  if (source instanceof WebAssembly.Module) return source;
  if (source instanceof ArrayBuffer || ArrayBuffer.isView(source)) {
    return WebAssembly.compile(source);
  }
  if (typeof Response !== 'undefined' && source instanceof Response) {
    return WebAssembly.compile(await source.arrayBuffer());
  }
  const targetUrl =
    source === undefined
      ? new URL('./pharos_core.wasm', import.meta.url)
      : source instanceof URL
        ? source
        : new URL(String(source), import.meta.url);

  if (targetUrl.protocol === 'file:') {
    const { readFile } = await import('node:fs/promises');
    return WebAssembly.compile(await readFile(targetUrl));
  }
  if (typeof fetch !== 'function') {
    throw new PharosWasmError('LOAD_FAILED', `Cannot fetch ${targetUrl.href}: fetch() unavailable.`);
  }
  const res = await fetch(targetUrl);
  if (!res.ok) {
    throw new PharosWasmError('LOAD_FAILED', `HTTP ${res.status} fetching ${targetUrl.href}`);
  }
  return WebAssembly.compile(await res.arrayBuffer());
}

export async function init(wasmBytes) {
  if (wasmBytes === undefined && runtime.state === 'ready') {
    return runtime.info;
  }
  const module = await compileWasmSource(wasmBytes);
  const imports = WebAssembly.Module.imports(module);
  if (imports.length !== 0) {
    const names = imports.map((i) => `${i.module}.${i.name}`).join(', ');
    throw new PharosWasmError(
      'NON_ZERO_IMPORTS',
      `Expected zero-import pharos_core.wasm, but found ${imports.length} import(s): ${names}`
    );
  }

  const instance = await WebAssembly.instantiate(module, {});
  const exportsObj = instance.exports;
  if (!(exportsObj.memory instanceof WebAssembly.Memory)) {
    throw new PharosWasmError('MISSING_EXPORT', 'WASM module must export linear memory "memory".');
  }
  for (const name of REQUIRED_EXPORTS) {
    if (typeof exportsObj[name] !== 'function') {
      throw new PharosWasmError('MISSING_EXPORT', `Missing required WASM export "${name}".`);
    }
  }
  if (typeof exportsObj.__wasm_call_ctors === 'function') {
    exportsObj.__wasm_call_ctors();
  }
  const abiVersion =
    typeof exportsObj.pharos_abi_version === 'function'
      ? Number(exportsObj.pharos_abi_version())
      : 1;
  const info = Object.freeze({
    abiVersion,
    importCount: 0,
    exports: Object.freeze(Object.keys(exportsObj)),
  });
  runtime = { state: 'ready', instance, exports: exportsObj, memory: exportsObj.memory, info };
  return info;
}

export function isInitialized() {
  return runtime.state === 'ready';
}

export function reset() {
  runtime = { state: 'uninitialized' };
}

function requireReady() {
  if (runtime.state !== 'ready') {
    throw new PharosWasmError('NOT_INITIALIZED', 'Call await init() before invoking Pharos WASM.');
  }
  return runtime;
}

function callInto(exportName, stringInputs, extraScalars = [], initialCap = 131072) {
  const { exports: e, memory } = requireReady();
  const fn = e[exportName];
  if (typeof fn !== 'function') {
    throw new PharosWasmError('MISSING_EXPORT', `Export "${exportName}" not present in WASM binary.`);
  }
  const allocated = [];
  const encodedArgs = [];
  try {
    for (const s of stringInputs) {
      const bytes = textEncoder.encode(s);
      if (bytes.length === 0) {
        encodedArgs.push(0, 0);
      } else {
        const ptr = e.blood_alloc(bytes.length, 16) >>> 0;
        if (ptr === 0) throw new PharosWasmError('ALLOC_FAILED', `blood_alloc(${bytes.length}) failed`);
        allocated.push([ptr, bytes.length]);
        new Uint8Array(memory.buffer, ptr, bytes.length).set(bytes);
        encodedArgs.push(ptr, bytes.length);
      }
    }

    let cap = initialCap;
    let trapped = false;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const outPtr = e.blood_alloc(cap, 16) >>> 0;
      if (outPtr === 0) throw new PharosWasmError('ALLOC_FAILED', `blood_alloc(${cap}) failed`);
      const outCap = cap;
      let nextCap = cap;
      try {
        const written = fn(...encodedArgs, ...extraScalars, outPtr, outCap);
        if (written >= 0) {
          return textDecoder.decode(new Uint8Array(memory.buffer, outPtr, written));
        }
        if (written === -1) {
          throw new PharosWasmError('INVALID_UTF8', `${exportName}: invalid UTF-8 input`);
        }
        if (written === -2) {
          throw new PharosWasmError('INVALID_JSON', `${exportName}: invalid JSON input`);
        }
        // Negative value < -2 is -required_len
        nextCap = Math.abs(written) + 64;
      } catch (err) {
        if (err instanceof WebAssembly.RuntimeError) {
          trapped = true;
          runtime = { state: 'uninitialized' };
        }
        throw err;
      } finally {
        if (!trapped) {
          e.blood_free(outPtr, outCap);
        }
      }
      cap = nextCap;
    }
    throw new PharosWasmError('BUFFER_TOO_SMALL', `${exportName}: output buffer retry exceeded`);
  } finally {
    if (!trapped) {
      for (const [ptr, len] of allocated) {
        e.blood_free(ptr, len);
      }
    }
  }
}

export function auditHtml(html, url = 'https://example.com/', formFactor = 'mobile') {
  if (typeof html !== 'string') throw new TypeError('html must be a string');
  if (typeof url !== 'string') throw new TypeError('url must be a string');
  const ff = encodeFormFactor(formFactor);
  return JSON.parse(callInto('pharos_audit_html_into', [html, url], [ff], 131072));
}

export function analyzeTrace(traceJson, formFactor = 'mobile') {
  const s = normalizeJsonString(traceJson, 'traceJson');
  const ff = encodeFormFactor(formFactor);
  return JSON.parse(callInto('pharos_analyze_trace_into', [s], [ff], 131072));
}

export function renderHtmlReport(lhrJson) {
  const s = normalizeJsonString(lhrJson, 'lhrJson');
  return callInto('pharos_render_html_into', [s], [], 262144);
}

export function renderSarif(lhrJson) {
  const s = normalizeJsonString(lhrJson, 'lhrJson');
  return JSON.parse(callInto('pharos_render_sarif_into', [s], [], 131072));
}

export function compareReports(baselineLhrJson, currentLhrJson) {
  const b = normalizeJsonString(baselineLhrJson, 'baselineLhrJson');
  const c = normalizeJsonString(currentLhrJson, 'currentLhrJson');
  return JSON.parse(callInto('pharos_compare_reports_into', [b, c], [], 65536));
}
