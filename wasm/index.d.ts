/**
 * Target device emulation profile for Pharos audits and Lantern simulation.
 */
export type FormFactor = 'mobile' | 'desktop';

/**
 * Valid input sources accepted by {@link init}.
 */
export type WasmSource =
  | BufferSource
  | WebAssembly.Module
  | Response
  | URL
  | string;

/**
 * Metadata returned by {@link init} once the zero-import WASM module is ready.
 */
export interface InitResult {
  /** ABI version reported by `pharos_abi_version()`, or `1` if omitted. */
  readonly abiVersion: number;
  /** Number of host imports declared by the module (always `0`). */
  readonly importCount: 0;
  /** Sorted list of all exported symbol names from the WASM module. */
  readonly exports: readonly string[];
}

/**
 * Structured error codes thrown by {@link PharosWasmError}.
 */
export type PharosWasmErrorCode =
  | 'NOT_INITIALIZED'
  | 'INVALID_FORM_FACTOR'
  | 'NON_ZERO_IMPORTS'
  | 'MISSING_EXPORT'
  | 'ALLOC_FAILED'
  | 'WASM_CALL_FAILED'
  | 'LOAD_FAILED';

/**
 * Error class thrown by `@pharos/wasm` on loader, ABI, or execution failures.
 */
export class PharosWasmError extends Error {
  readonly code: PharosWasmErrorCode;
  constructor(code: PharosWasmErrorCode, message: string, options?: ErrorOptions);
}

/**
 * Numeric `form_factor` ABI enum constants matching `wasm/ABI.md`.
 */
export declare const FORM_FACTOR: {
  readonly mobile: 0;
  readonly desktop: 1;
};

/**
 * Loads and instantiates `pharos_core.wasm` with ZERO host imports (`{}`).
 *
 * When called with no argument, loads `./pharos_core.wasm` adjacent to this module
 * (using `node:fs/promises` in Node.js or `fetch()` in browsers/edge runtimes).
 *
 * Calling `init()` with no arguments when already initialized is a fast no-op.
 */
export function init(wasmBytes?: WasmSource): Promise<InitResult>;

/**
 * Returns `true` if `init()` has succeeded and the WASM instance is ready.
 */
export function isInitialized(): boolean;

/**
 * Releases the cached WASM instance so `init()` can be called again cleanly.
 */
export function reset(): void;

/**
 * Audits raw HTML + URL through `pharos_core` and returns a Lighthouse v12/13 LHR JSON string.
 *
 * @param html Raw HTML document string.
 * @param url Canonical/requested page URL.
 * @param formFactor Emulation profile (`'mobile'` default, or `'desktop'`).
 * @returns Lighthouse LHR v12/13 JSON string.
 */
export function auditHtml(
  html: string,
  url: string,
  formFactor?: FormFactor
): string;

/**
 * Parses a Chrome Trace Event JSON string (or object), runs Lantern simulation +
 * Lighthouse v12/13 scoring, and returns an LHR JSON string.
 *
 * @param traceJson Chrome Trace JSON string (or serializable object).
 * @param formFactor Emulation profile (`'mobile'` default, or `'desktop'`).
 * @returns Lighthouse LHR v12/13 JSON string.
 */
export function analyzeTrace(
  traceJson: string | Record<string, unknown>,
  formFactor?: FormFactor
): string;

/**
 * Renders a Lighthouse LHR JSON report into a self-contained interactive HTML document.
 *
 * @param lhrJson Lighthouse LHR JSON string (or serializable object).
 * @returns Self-contained HTML document string.
 */
export function renderHtmlReport(lhrJson: string | Record<string, unknown>): string;

/**
 * Converts a Lighthouse LHR JSON report into a SARIF 2.1.0 JSON string for GitHub Code Scanning.
 *
 * @param lhrJson Lighthouse LHR JSON string (or serializable object).
 * @returns SARIF 2.1.0 JSON string.
 */
export function renderSarif(lhrJson: string | Record<string, unknown>): string;

/**
 * Computes a structured regression diff between baseline and current LHR JSON reports.
 *
 * @param baselineLhrJson Baseline LHR JSON string (or serializable object).
 * @param currentLhrJson Current LHR JSON string (or serializable object).
 * @returns Regression diff JSON string.
 */
export function compareReports(
  baselineLhrJson: string | Record<string, unknown>,
  currentLhrJson: string | Record<string, unknown>
): string;
