# Pharos WebAssembly Linear-Memory ABI Contract (`v1`)

This document specifies the exact byte-for-byte binary interface between `pkg/pharos_core/wasm_api.blood` (compiled to `pharos_core.wasm` for `wasm32-unknown-unknown`) and `@pharos/wasm` (`wasm/index.mjs`).

## 1. Zero-Import Invariant

`pharos_core` declares `caps: []` in Blood. The compiled `pharos_core.wasm` module **MUST have zero host imports**:

```js
WebAssembly.Module.imports(mod).length === 0
WebAssembly.instantiate(mod, {})
```

`@pharos/wasm` enforces this invariant at `init()` time and rejects any module that requests host imports (including WASI, env, or JS glue).

## 2. Linear Memory Export

The module MUST export its linear memory under the exact name:

- `memory` (`WebAssembly.Memory`)

All pointers (`*_ptr`) are unsigned 32-bit byte offsets into `memory.buffer`.
All lengths (`*_len`) are unsigned 32-bit byte counts (UTF-8 encoded, **not** null-terminated).

## 3. Exported Functions

All scalar arguments and return values use `wasm32` `i32` (interpreted as unsigned `u32` via `>>> 0` in JavaScript).

### 3.1 Memory Management & Status (Required)

| Export | Signature | Semantics |
| --- | --- | --- |
| `pharos_alloc` | `(len: i32) -> i32` | Allocates `len` contiguous bytes in linear memory. Returns non-zero byte offset `ptr`, or `0` on failure / `len == 0`. |
| `pharos_free` | `(ptr: i32, len: i32) -> ()` | Releases a buffer allocated by `pharos_alloc` or returned by any `pharos_*` entrypoint. `ptr == 0` MUST be a safe no-op. |
| `pharos_last_len` | `() -> i32` | Returns the byte length of the UTF-8 buffer produced by the most recent `pharos_*` call (or the error message length if the call returned `0`). |
| `pharos_last_error` *(optional)* | `() -> i32` | Returns a pointer to a UTF-8 diagnostic message if the most recent call failed (with byte length in `pharos_last_len()`), or `0` if none. Owned by the module (caller MUST NOT free). |
| `pharos_abi_version` *(optional)* | `() -> i32` | Returns ABI version integer `1`. |

### 3.2 Core Audit & Report Entrypoints

| Export | Signature | Required | Input Encoding | Return Value |
| --- | --- | :---: | --- | --- |
| `pharos_audit_html` | `(html_ptr: i32, html_len: i32, url_ptr: i32, url_len: i32, form_factor: i32) -> i32` | Yes | UTF-8 HTML, UTF-8 URL, `form_factor` (`0` = mobile, `1` = desktop) | Pointer to UTF-8 LHR v12/13 JSON (`len = pharos_last_len()`), or `0` on error. |
| `pharos_analyze_trace` | `(trace_ptr: i32, trace_len: i32, form_factor: i32) -> i32` | Yes | UTF-8 Chrome Trace JSON, `form_factor` (`0` = mobile, `1` = desktop) | Pointer to UTF-8 LHR v12/13 JSON (`len = pharos_last_len()`), or `0` on error. |
| `pharos_render_html` | `(lhr_ptr: i32, lhr_len: i32) -> i32` | Optional* | UTF-8 LHR v12/13 JSON | Pointer to UTF-8 self-contained HTML report (`len = pharos_last_len()`), or `0` on error. |
| `pharos_render_sarif` | `(lhr_ptr: i32, lhr_len: i32) -> i32` | Optional* | UTF-8 LHR v12/13 JSON | Pointer to UTF-8 SARIF 2.1.0 JSON (`len = pharos_last_len()`), or `0` on error. |
| `pharos_compare_reports` | `(base_ptr: i32, base_len: i32, curr_ptr: i32, curr_len: i32) -> i32` | Optional* | UTF-8 baseline LHR JSON, UTF-8 current LHR JSON | Pointer to UTF-8 regression diff JSON (`len = pharos_last_len()`), or `0` on error. |

*\*Optional at module load time; calling the corresponding JS wrapper throws `PharosWasmError` with `code = 'MISSING_EXPORT'` if the WASM binary omits that export.*

## 4. `form_factor` Integer Encoding

| Value | Meaning |
| ---: | --- |
| `0` | `FormFactor.Mobile` (default) |
| `1` | `FormFactor.Desktop` |

Any other integer value MUST be rejected by the JS wrapper before crossing the WASM boundary and treated as `Mobile` defensively inside `wasm_api.blood`.

## 5. Memory Ownership & Calling Protocol

For every call taking string inputs `s_1, ..., s_k` and returning a UTF-8 string:

1. **Encode:** Host encodes each input string to UTF-8 bytes (`Uint8Array`).
2. **Allocate inputs:** For each input `i` with `bytes.byteLength > 0`:
   - Call `ptr_i = pharos_alloc(bytes.byteLength)`.
   - Re-read `memory.buffer` **after** each `pharos_alloc` (allocation may trigger `memory.grow`, detaching prior `ArrayBuffer` views).
   - Copy `bytes` into `new Uint8Array(memory.buffer, ptr_i >>> 0, bytes.byteLength)`.
   - For empty strings (`byteLength === 0`), pass `ptr_i = 0, len_i = 0` without allocating.
3. **Invoke:** Call `out_ptr = pharos_*(ptr_1, len_1, ..., ptr_k, len_k) >>> 0`.
4. **Read result:**
   - Call `out_len = pharos_last_len() >>> 0`.
   - If `out_ptr === 0`:
     - If `out_len === 0` and `pharos_last_error` is not set (or returns `0`), treat empty result as error unless explicitly permitted.
     - If `pharos_last_error` is exported, read diagnostic text from `err_ptr = pharos_last_error() >>> 0` with length `out_len` and throw `PharosWasmError`.
   - Otherwise, copy/decode `new Uint8Array(memory.buffer, out_ptr, out_len)` as UTF-8.
5. **Free in `finally`:**
   - If `out_ptr !== 0`, call `pharos_free(out_ptr, out_len)`.
   - For every allocated input `ptr_i !== 0`, call `pharos_free(ptr_i, len_i)`.

## 6. Concurrency & Re-entrancy

Because `pharos_last_len()` is module-global linear-memory state, a single `WebAssembly.Instance` is single-threaded and non-reentrant. In JavaScript (single-threaded per realm / Web Worker), every wrapper call executes synchronously from allocation through `pharos_free`, so no interleaving can occur. Multi-threaded hosts should instantiate one `WebAssembly.Instance` per worker.
