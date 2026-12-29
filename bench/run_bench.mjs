#!/usr/bin/env node
/**
 * Pharos vs Google Lighthouse — Reproducible Differential Benchmark Harness
 *
 * Measures wall time (ms), peak RSS RAM (KB via `/usr/bin/time -v` or `/proc`),
 * and all 4 category scores (Performance, Accessibility, Best Practices, SEO)
 * for BOTH Pharos and `npx lighthouse`, computing per-category |pharos - lh|
 * deltas, speedup multiplier, RAM ratio, and verifying the Δ <= 3 parity gate.
 *
 * Usage:
 *   node bench/run_bench.mjs [options]
 *
 * Options:
 *   --local                   Run against deterministic local fixture server (4 pages)
 *   --sites N                 Limit number of sites to benchmark
 *   --pharos PATH             Path to pharos binary (default: ./bin/pharos or pharos on PATH)
 *   --form-factor MODE        mobile | desktop (default: mobile)
 *   --cdp MODE                smart | all | static-only (default: smart)
 *   --parity-threshold N      Max allowed |pharos - lighthouse| score delta (default: 3)
 *   --timeout-ms N            Per-audit timeout in milliseconds (default: 120000)
 *   --out-dir DIR             Output directory (default: bench/results)
 *   --chrome-path PATH        Optional CHROME_PATH for Lighthouse & Pharos
 *   --skip-lighthouse         Run only Pharos (for quick local profiling)
 *   --skip-pharos             Run only Lighthouse (for baseline capture)
 *   --no-fail-gate            Always exit 0 even if parity gate fails
 *   -h, --help                Show help
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { startFixtureServer } from './local_fixtures.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const CATEGORIES = [
  { id: 'performance', short: 'Perf', label: 'Performance' },
  { id: 'accessibility', short: 'A11y', label: 'Accessibility' },
  { id: 'best-practices', short: 'BP', label: 'Best Practices' },
  { id: 'seo', short: 'SEO', label: 'SEO' },
];

const CWV_AUDITS = [
  'first-contentful-paint',
  'largest-contentful-paint',
  'total-blocking-time',
  'cumulative-layout-shift',
  'speed-index',
  'server-response-time',
];

function printHelp() {
  console.log(`Pharos vs Google Lighthouse Differential Benchmark Harness

Usage:
  node bench/run_bench.mjs [options]

Options:
  --local                   Benchmark 4 deterministic offline fixture pages
  --sites N                 Run only the first N sites
  --pharos PATH             Path to pharos executable (default: ./bin/pharos)
  --form-factor MODE        mobile | desktop (default: mobile)
  --cdp MODE                smart | all | static-only (default: smart)
  --parity-threshold N      Parity gate threshold in score points (default: 3)
  --timeout-ms N            Timeout per tool invocation in ms (default: 120000)
  --out-dir DIR             Results directory (default: bench/results)
  --chrome-path PATH        Explicit Chromium/Chrome binary path
  --skip-lighthouse         Skip npx lighthouse runs
  --skip-pharos             Skip pharos runs
  --no-fail-gate            Do not exit non-zero on parity gate failure
  -h, --help                Show this help text`);
}

/**
 * @param {string[]} argv
 */
function parseArgs(argv) {
  const opts = {
    local: false,
    sitesLimit: null,
    pharosBin: './bin/pharos',
    formFactor: 'mobile',
    cdpMode: 'smart',
    parityThreshold: 3,
    timeoutMs: 120_000,
    outDir: path.join(__dirname, 'results'),
    chromePath: process.env.CHROME_PATH || null,
    skipLighthouse: false,
    skipPharos: false,
    failGate: true,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) {
        throw new Error(`Missing value for option ${arg}`);
      }
      return argv[++i];
    };

    if (arg === '--local') {
      opts.local = true;
    } else if (arg === '--sites') {
      const n = Number(next());
      if (!Number.isInteger(n) || n <= 0) {
        throw new Error(`--sites must be a positive integer (got ${n})`);
      }
      opts.sitesLimit = n;
    } else if (arg === '--pharos') {
      opts.pharosBin = next();
    } else if (arg === '--form-factor') {
      const v = next();
      if (v !== 'mobile' && v !== 'desktop') {
        throw new Error(`--form-factor must be "mobile" or "desktop" (got "${v}")`);
      }
      opts.formFactor = v;
    } else if (arg === '--cdp') {
      const v = next();
      if (v !== 'smart' && v !== 'all' && v !== 'static-only') {
        throw new Error(`--cdp must be "smart", "all", or "static-only" (got "${v}")`);
      }
      opts.cdpMode = v;
    } else if (arg === '--parity-threshold') {
      const n = Number(next());
      if (!Number.isFinite(n) || n < 0) {
        throw new Error(`--parity-threshold must be >= 0 (got ${n})`);
      }
      opts.parityThreshold = n;
    } else if (arg === '--timeout-ms') {
      const n = Number(next());
      if (!Number.isFinite(n) || n < 1000) {
        throw new Error(`--timeout-ms must be >= 1000 (got ${n})`);
      }
      opts.timeoutMs = n;
    } else if (arg === '--out-dir') {
      opts.outDir = path.resolve(next());
    } else if (arg === '--chrome-path') {
      opts.chromePath = next();
    } else if (arg === '--skip-lighthouse') {
      opts.skipLighthouse = true;
    } else if (arg === '--skip-pharos') {
      opts.skipPharos = true;
    } else if (arg === '--no-fail-gate') {
      opts.failGate = false;
    } else if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  return opts;
}

function hasGnuTime() {
  return fs.existsSync('/usr/bin/time');
}

/**
 * Parses `Maximum resident set size (kbytes): N` from `/usr/bin/time -v` output.
 * @param {string} text
 * @returns {number | null}
 */
function parseMaxRssKb(text) {
  const m = text.match(/Maximum resident set size \(kbytes\):\s*(\d+)/i);
  if (!m) return null;
  const kb = Number(m[1]);
  return Number.isFinite(kb) && kb > 0 ? kb : null;
}

/**
 * Reads peak RSS (VmHWM) in KB from `/proc/<pid>/status` on Linux as a fallback.
 * @param {number} pid
 * @returns {number | null}
 */
function readProcVmHwmKb(pid) {
  try {
    const text = fs.readFileSync(`/proc/${pid}/status`, 'utf8');
    const m = text.match(/^VmHWM:\s*(\d+)\s*kB/m);
    if (!m) return null;
    const kb = Number(m[1]);
    return Number.isFinite(kb) && kb > 0 ? kb : null;
  } catch {
    return null;
  }
}

/**
 * Spawns a command, measuring exact wall time (ms) and peak RSS (KB).
 *
 * @param {string} cmd
 * @param {string[]} args
 * @param {{ timeoutMs: number, env?: NodeJS.ProcessEnv, cwd?: string }} options
 * @returns {Promise<{ exitCode: number | null, signal: string | null, timedOut: boolean, wallMs: number, peakRssKb: number | null, stdout: string, stderr: string }>}
 */
async function runMeasuredCommand(cmd, args, options) {
  const useGnuTime = hasGnuTime();
  const timeFile = useGnuTime
    ? path.join(os.tmpdir(), `pharos-time-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.txt`)
    : null;

  const actualCmd = useGnuTime ? '/usr/bin/time' : cmd;
  const actualArgs = useGnuTime ? ['-v', '-o', timeFile, '--', cmd, ...args] : args;

  const t0 = performance.now();

  return new Promise((resolve) => {
    const child = spawn(actualCmd, actualArgs, {
      cwd: options.cwd || REPO_ROOT,
      env: { ...process.env, ...(options.env || {}) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const stdoutChunks = [];
    const stderrChunks = [];
    let timedOut = false;
    let sampledPeakKb = null;

    child.stdout.on('data', (chunk) => stdoutChunks.push(chunk));
    child.stderr.on('data', (chunk) => stderrChunks.push(chunk));

    // Fallback `/proc` sampler when GNU time is unavailable.
    let sampler = null;
    if (!useGnuTime && process.platform === 'linux' && child.pid) {
      sampler = setInterval(() => {
        const kb = readProcVmHwmKb(child.pid);
        if (kb !== null && (sampledPeakKb === null || kb > sampledPeakKb)) {
          sampledPeakKb = kb;
        }
      }, 25);
    }

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 3000).unref();
    }, options.timeoutMs);

    child.on('error', (err) => {
      clearTimeout(timer);
      if (sampler) clearInterval(sampler);
      const wallMs = Math.round((performance.now() - t0) * 100) / 100;
      if (timeFile && fs.existsSync(timeFile)) {
        try { fs.unlinkSync(timeFile); } catch {}
      }
      resolve({
        exitCode: null,
        signal: null,
        timedOut,
        wallMs,
        peakRssKb: sampledPeakKb,
        stdout: Buffer.concat(stdoutChunks).toString('utf8'),
        stderr: `${Buffer.concat(stderrChunks).toString('utf8')}\n${err.message}`.trim(),
      });
    });

    child.on('close', (code, signal) => {
      clearTimeout(timer);
      if (sampler) clearInterval(sampler);
      const wallMs = Math.round((performance.now() - t0) * 100) / 100;

      let peakRssKb = sampledPeakKb;
      if (timeFile && fs.existsSync(timeFile)) {
        try {
          const timeOut = fs.readFileSync(timeFile, 'utf8');
          const parsed = parseMaxRssKb(timeOut);
          if (parsed !== null) peakRssKb = parsed;
        } catch {
          // ignore
        } finally {
          try { fs.unlinkSync(timeFile); } catch {}
        }
      }

      resolve({
        exitCode: code,
        signal,
        timedOut,
        wallMs,
        peakRssKb,
        stdout: Buffer.concat(stdoutChunks).toString('utf8'),
        stderr: Buffer.concat(stderrChunks).toString('utf8'),
      });
    });
  });
}

/**
 * Extracts normalized 0-100 category scores and Core Web Vitals from an LHR JSON object.
 *
 * @param {any} lhr
 */
function extractLhrMetrics(lhr) {
  /** @type {Record<string, number | null>} */
  const scores = {};
  for (const cat of CATEGORIES) {
    const raw = lhr?.categories?.[cat.id]?.score;
    scores[cat.id] =
      typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw * 100) : null;
  }

  /** @type {Record<string, number | null>} */
  const cwv = {};
  for (const auditId of CWV_AUDITS) {
    const raw = lhr?.audits?.[auditId]?.numericValue;
    cwv[auditId] = typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
  }

  return {
    lighthouseVersion: lhr?.lighthouseVersion || null,
    userAgent: lhr?.userAgent || null,
    finalUrl: lhr?.finalDisplayedUrl || lhr?.finalUrl || null,
    scores,
    cwv,
  };
}

/**
 * Resolves the Pharos executable path.
 * @param {string} requested
 */
function resolvePharosBinary(requested) {
  if (path.isAbsolute(requested) && fs.existsSync(requested)) return requested;
  const fromCwd = path.resolve(process.cwd(), requested);
  if (fs.existsSync(fromCwd)) return fromCwd;
  const fromRepo = path.resolve(REPO_ROOT, requested);
  if (fs.existsSync(fromRepo)) return fromRepo;
  return requested;
}

/**
 * Runs Pharos on a single URL and captures wall time, RSS, and LHR scores.
 */
async function runPharosAudit(site, opts, tmpDir) {
  const outJson = path.join(tmpDir, `pharos-${site.id}.lhr.json`);
  const pharosBin = resolvePharosBinary(opts.pharosBin);
  const ff = opts.formFactor || site.formFactor || 'mobile';

  const args = ['audit', site.url, '--form-factor', ff, '--json-out', outJson];
  if (opts.cdpMode === 'static-only') {
    args.push('--static-only');
  } else {
    args.push('--cdp', opts.cdpMode);
  }

  const env = opts.chromePath ? { CHROME_PATH: opts.chromePath } : {};
  const run = await runMeasuredCommand(pharosBin, args, {
    timeoutMs: opts.timeoutMs,
    env,
  });

  let lhr = null;
  let parseError = null;
  if (fs.existsSync(outJson)) {
    try {
      lhr = JSON.parse(fs.readFileSync(outJson, 'utf8'));
    } catch (err) {
      parseError = `Invalid JSON in ${outJson}: ${err.message}`;
    }
  } else if (run.stdout.trim().startsWith('{')) {
    try {
      lhr = JSON.parse(run.stdout);
    } catch (err) {
      parseError = `Invalid JSON on stdout: ${err.message}`;
    }
  }

  const ok = !run.timedOut && lhr !== null;
  const extracted = lhr ? extractLhrMetrics(lhr) : null;

  return {
    ok,
    exitCode: run.exitCode,
    timedOut: run.timedOut,
    wallMs: run.wallMs,
    peakRssKb: run.peakRssKb,
    error: ok
      ? null
      : parseError ||
        (run.timedOut
          ? `Timed out after ${opts.timeoutMs} ms`
          : (run.stderr || `Exit code ${run.exitCode}`).slice(0, 400)),
    ...(extracted || { scores: null, cwv: null, finalUrl: null }),
  };
}

/**
 * Runs `npx lighthouse` on a single URL and captures wall time, RSS, and LHR scores.
 */
async function runLighthouseAudit(site, opts, tmpDir) {
  const outJson = path.join(tmpDir, `lighthouse-${site.id}.lhr.json`);
  const ff = opts.formFactor || site.formFactor || 'mobile';

  const args = [
    '--yes',
    'lighthouse',
    site.url,
    '--output=json',
    `--output-path=${outJson}`,
    '--quiet',
    '--chrome-flags=--headless=new --no-sandbox --disable-gpu',
  ];
  if (ff === 'desktop') {
    args.push('--preset=desktop');
  }

  const env = opts.chromePath ? { CHROME_PATH: opts.chromePath } : {};
  const run = await runMeasuredCommand('npx', args, {
    timeoutMs: opts.timeoutMs,
    env,
  });

  let lhr = null;
  let parseError = null;
  if (fs.existsSync(outJson)) {
    try {
      lhr = JSON.parse(fs.readFileSync(outJson, 'utf8'));
    } catch (err) {
      parseError = `Invalid JSON in ${outJson}: ${err.message}`;
    }
  } else if (run.stdout.trim().startsWith('{')) {
    try {
      lhr = JSON.parse(run.stdout);
    } catch (err) {
      parseError = `Invalid JSON on stdout: ${err.message}`;
    }
  }

  const ok = !run.timedOut && lhr !== null;
  const extracted = lhr ? extractLhrMetrics(lhr) : null;

  return {
    ok,
    exitCode: run.exitCode,
    timedOut: run.timedOut,
    wallMs: run.wallMs,
    peakRssKb: run.peakRssKb,
    error: ok
      ? null
      : parseError ||
        (run.timedOut
          ? `Timed out after ${opts.timeoutMs} ms`
          : (run.stderr || `Exit code ${run.exitCode}`).slice(0, 400)),
    ...(extracted || { scores: null, cwv: null, finalUrl: null }),
  };
}

/**
 * @param {number[]} values
 * @returns {number | null}
 */
function mean(values) {
  if (values.length === 0) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  return Math.round((sum / values.length) * 100) / 100;
}

/**
 * @param {number[]} values
 * @returns {number | null}
 */
function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const med =
    sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return Math.round(med * 100) / 100;
}

/**
 * Computes per-site deltas and aggregate parity / speedup / RAM statistics.
 */
function computeSummary(results, parityThreshold) {
  const allAbsDeltas = [];
  /** @type {Record<string, number[]>} */
  const catAbsDeltas = Object.fromEntries(CATEGORIES.map((c) => [c.id, []]));
  const speedups = [];
  const ramRatios = [];
  const pharosTimes = [];
  const lhTimes = [];
  const pharosRss = [];
  const lhRss = [];

  for (const r of results) {
    /** @type {Record<string, { abs: number | null, signed: number | null }>} */
    const deltas = {};
    let siteMaxDelta = null;

    for (const cat of CATEGORIES) {
      const pScore = r.pharos?.ok ? r.pharos.scores?.[cat.id] : null;
      const lScore = r.lighthouse?.ok ? r.lighthouse.scores?.[cat.id] : null;
      if (typeof pScore === 'number' && typeof lScore === 'number') {
        const signed = pScore - lScore;
        const abs = Math.abs(signed);
        deltas[cat.id] = { abs, signed };
        catAbsDeltas[cat.id].push(abs);
        allAbsDeltas.push(abs);
        if (siteMaxDelta === null || abs > siteMaxDelta) {
          siteMaxDelta = abs;
        }
      } else {
        deltas[cat.id] = { abs: null, signed: null };
      }
    }

    r.deltas = deltas;
    r.maxDelta = siteMaxDelta;
    r.parityPass = siteMaxDelta === null ? null : siteMaxDelta <= parityThreshold;

    if (r.pharos?.ok && typeof r.pharos.wallMs === 'number') {
      pharosTimes.push(r.pharos.wallMs);
    }
    if (r.lighthouse?.ok && typeof r.lighthouse.wallMs === 'number') {
      lhTimes.push(r.lighthouse.wallMs);
    }
    if (
      r.pharos?.ok &&
      r.lighthouse?.ok &&
      r.pharos.wallMs > 0 &&
      r.lighthouse.wallMs > 0
    ) {
      speedups.push(r.lighthouse.wallMs / r.pharos.wallMs);
    }

    if (r.pharos?.ok && typeof r.pharos.peakRssKb === 'number') {
      pharosRss.push(r.pharos.peakRssKb);
    }
    if (r.lighthouse?.ok && typeof r.lighthouse.peakRssKb === 'number') {
      lhRss.push(r.lighthouse.peakRssKb);
    }
    if (
      r.pharos?.ok &&
      r.lighthouse?.ok &&
      r.pharos.peakRssKb > 0 &&
      r.lighthouse.peakRssKb > 0
    ) {
      ramRatios.push(r.lighthouse.peakRssKb / r.pharos.peakRssKb);
    }
  }

  /** @type {Record<string, { count: number, meanDelta: number | null, maxDelta: number | null, pass: boolean | null }>} */
  const byCategory = {};
  for (const cat of CATEGORIES) {
    const arr = catAbsDeltas[cat.id];
    const maxD = arr.length > 0 ? Math.max(...arr) : null;
    byCategory[cat.id] = {
      count: arr.length,
      meanDelta: mean(arr),
      maxDelta: maxD,
      pass: maxD === null ? null : maxD <= parityThreshold,
    };
  }

  const overallMaxDelta = allAbsDeltas.length > 0 ? Math.max(...allAbsDeltas) : null;
  const overallMeanDelta = mean(allAbsDeltas);
  const parityGateStatus =
    overallMaxDelta === null
      ? 'INCOMPLETE'
      : overallMaxDelta <= parityThreshold
        ? 'PASS'
        : 'FAIL';

  return {
    sitesTotal: results.length,
    pharosSuccessCount: results.filter((r) => r.pharos?.ok).length,
    lighthouseSuccessCount: results.filter((r) => r.lighthouse?.ok).length,
    pairedScoreCount: allAbsDeltas.length,
    parityThreshold,
    parityGateStatus,
    overallMeanDelta,
    overallMaxDelta,
    byCategory,
    timing: {
      pharosMeanMs: mean(pharosTimes),
      pharosMedianMs: median(pharosTimes),
      lighthouseMeanMs: mean(lhTimes),
      lighthouseMedianMs: median(lhTimes),
      speedupMeanX: mean(speedups),
      speedupMedianX: median(speedups),
    },
    memory: {
      pharosMeanRssKb: mean(pharosRss),
      pharosMedianRssKb: median(pharosRss),
      lighthouseMeanRssKb: mean(lhRss),
      lighthouseMedianRssKb: median(lhRss),
      ramRatioMeanX: mean(ramRatios),
      ramRatioMedianX: median(ramRatios),
    },
  };
}

function fmtNum(v, suffix = '') {
  if (v === null || v === undefined) return '—';
  return `${v}${suffix}`;
}

function fmtMbFromKb(kb) {
  if (kb === null || kb === undefined) return '—';
  return `${(kb / 1024).toFixed(1)} MB`;
}

function fmtPair(p, l, deltaObj) {
  const pStr = p === null || p === undefined ? '—' : String(p);
  const lStr = l === null || l === undefined ? '—' : String(l);
  if (deltaObj && deltaObj.abs !== null) {
    const sign = deltaObj.signed > 0 ? '+' : '';
    return `${pStr} / ${lStr} (${sign}${deltaObj.signed})`;
  }
  return `${pStr} / ${lStr}`;
}

/**
 * Generates `bench/results/BENCHMARK.md`.
 */
function renderBenchmarkMarkdown(payload) {
  const { meta, summary, results } = payload;
  const lines = [];

  lines.push('# Pharos vs Google Lighthouse — Differential Benchmark Report');
  lines.push('');
  lines.push(`- **Generated:** ${meta.timestamp}`);
  lines.push(`- **Mode:** \`${meta.mode}\` · **Form Factor:** \`${meta.formFactor}\` · **CDP:** \`${meta.cdpMode}\``);
  lines.push(`- **Host:** ${meta.host.platform}/${meta.host.arch} · ${meta.host.cpus} CPUs · Node ${meta.host.nodeVersion}`);
  lines.push(`- **Parity Gate (Δ ≤ ${summary.parityThreshold} pts):** **${summary.parityGateStatus}**`);
  lines.push('');

  lines.push('## Executive Summary');
  lines.push('');
  lines.push('| Metric | Pharos | Google Lighthouse | Ratio / Delta |');
  lines.push('| --- | ---: | ---: | ---: |');
  lines.push(
    `| Median Wall Time | ${fmtNum(summary.timing.pharosMedianMs, ' ms')} | ${fmtNum(summary.timing.lighthouseMedianMs, ' ms')} | **${fmtNum(summary.timing.speedupMedianX, 'x faster')}** |`
  );
  lines.push(
    `| Mean Wall Time | ${fmtNum(summary.timing.pharosMeanMs, ' ms')} | ${fmtNum(summary.timing.lighthouseMeanMs, ' ms')} | ${fmtNum(summary.timing.speedupMeanX, 'x faster')} |`
  );
  lines.push(
    `| Median Peak RSS | ${fmtMbFromKb(summary.memory.pharosMedianRssKb)} | ${fmtMbFromKb(summary.memory.lighthouseMedianRssKb)} | **${fmtNum(summary.memory.ramRatioMedianX, 'x less RAM')}** |`
  );
  lines.push(
    `| Mean Peak RSS | ${fmtMbFromKb(summary.memory.pharosMeanRssKb)} | ${fmtMbFromKb(summary.memory.lighthouseMeanRssKb)} | ${fmtNum(summary.memory.ramRatioMeanX, 'x less RAM')} |`
  );
  lines.push(
    `| Overall Score Δ (Mean / Max) | — | — | ${fmtNum(summary.overallMeanDelta, ' pts')} / ${fmtNum(summary.overallMaxDelta, ' pts')} |`
  );
  lines.push('');

  lines.push('## Category Parity Breakdown');
  lines.push('');
  lines.push('| Category | Paired Sites | Mean |Δ| | Max |Δ| | Gate (Δ ≤ ' + summary.parityThreshold + ') |');
  lines.push('| --- | ---: | ---: | ---: | :---: |');
  for (const cat of CATEGORIES) {
    const s = summary.byCategory[cat.id];
    const verdict = s.pass === null ? '—' : s.pass ? 'PASS' : 'FAIL';
    lines.push(
      `| ${cat.label} | ${s.count} | ${fmtNum(s.meanDelta, ' pts')} | ${fmtNum(s.maxDelta, ' pts')} | ${verdict} |`
    );
  }
  lines.push('');

  lines.push('## Per-Site Results (`Pharos / Lighthouse (signed Δ)`)');
  lines.push('');
  lines.push('| Site | Perf | A11y | BP | SEO | Wall (ms) P / LH | RSS (MB) P / LH | Max |Δ| |');
  lines.push('| --- | :---: | :---: | :---: | :---: | ---: | ---: | ---: |');
  for (const r of results) {
    const pTime = r.pharos?.ok ? `${Math.round(r.pharos.wallMs)}` : 'ERR';
    const lTime = r.lighthouse?.ok ? `${Math.round(r.lighthouse.wallMs)}` : 'ERR';
    const pMem = r.pharos?.peakRssKb ? (r.pharos.peakRssKb / 1024).toFixed(1) : '—';
    const lMem = r.lighthouse?.peakRssKb ? (r.lighthouse.peakRssKb / 1024).toFixed(1) : '—';
    lines.push(
      `| ${r.site.name} | ${fmtPair(r.pharos?.scores?.performance, r.lighthouse?.scores?.performance, r.deltas.performance)} | ${fmtPair(r.pharos?.scores?.accessibility, r.lighthouse?.scores?.accessibility, r.deltas.accessibility)} | ${fmtPair(r.pharos?.scores?.['best-practices'], r.lighthouse?.scores?.['best-practices'], r.deltas['best-practices'])} | ${fmtPair(r.pharos?.scores?.seo, r.lighthouse?.scores?.seo, r.deltas.seo)} | ${pTime} / ${lTime} | ${pMem} / ${lMem} | ${fmtNum(r.maxDelta)} |`
    );
  }
  lines.push('');

  const errors = results.filter((r) => (r.pharos && !r.pharos.ok) || (r.lighthouse && !r.lighthouse.ok));
  if (errors.length > 0) {
    lines.push('## Diagnostics / Errors');
    lines.push('');
    for (const r of errors) {
      if (r.pharos && !r.pharos.ok) {
        lines.push(`- **${r.site.id} (Pharos):** ${r.pharos.error}`);
      }
      if (r.lighthouse && !r.lighthouse.ok) {
        lines.push(`- **${r.site.id} (Lighthouse):** ${r.lighthouse.error}`);
      }
    }
    lines.push('');
  }

  lines.push('## Reproduce');
  lines.push('');
  lines.push('```bash');
  lines.push(meta.command);
  lines.push('```');
  lines.push('');

  return lines.join('\n');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  let fixtureHandle = null;
  let sites = [];

  if (opts.local) {
    fixtureHandle = await startFixtureServer({ host: '127.0.0.1', port: 0 });
    sites = fixtureHandle.sites;
    console.log(`Started deterministic local fixture server at ${fixtureHandle.baseUrl}`);
  } else {
    const sitesConfig = JSON.parse(
      fs.readFileSync(path.join(__dirname, 'sites.json'), 'utf8')
    );
    sites = sitesConfig.sites;
  }

  if (opts.sitesLimit !== null) {
    sites = sites.slice(0, opts.sitesLimit);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pharos-bench-'));
  const results = [];

  try {
    console.log(
      `Benchmarking ${sites.length} site(s) [mode=${opts.local ? 'local' : 'public'}, formFactor=${opts.formFactor}, cdp=${opts.cdpMode}, parity<=±${opts.parityThreshold}]`
    );

    for (let i = 0; i < sites.length; i++) {
      const site = sites[i];
      console.log(`\n[${i + 1}/${sites.length}] ${site.name} (${site.url})`);

      let pharosRes = null;
      if (!opts.skipPharos) {
        process.stdout.write('  -> Pharos... ');
        pharosRes = await runPharosAudit(site, opts, tmpDir);
        console.log(
          pharosRes.ok
            ? `OK (${pharosRes.wallMs} ms, RSS ${fmtMbFromKb(pharosRes.peakRssKb)}, scores P=${pharosRes.scores.performance} A=${pharosRes.scores.accessibility} BP=${pharosRes.scores['best-practices']} SEO=${pharosRes.scores.seo})`
            : `FAILED (${pharosRes.error})`
        );
      }

      let lhRes = null;
      if (!opts.skipLighthouse) {
        process.stdout.write('  -> Lighthouse... ');
        lhRes = await runLighthouseAudit(site, opts, tmpDir);
        console.log(
          lhRes.ok
            ? `OK (${lhRes.wallMs} ms, RSS ${fmtMbFromKb(lhRes.peakRssKb)}, scores P=${lhRes.scores.performance} A=${lhRes.scores.accessibility} BP=${lhRes.scores['best-practices']} SEO=${lhRes.scores.seo})`
            : `FAILED (${lhRes.error})`
        );
      }

      results.push({
        site,
        pharos: pharosRes,
        lighthouse: lhRes,
        deltas: {},
        maxDelta: null,
        parityPass: null,
      });
    }
  } finally {
    if (fixtureHandle) {
      await fixtureHandle.close();
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const summary = computeSummary(results, opts.parityThreshold);
  const payload = {
    schemaVersion: 1,
    meta: {
      timestamp: new Date().toISOString(),
      mode: opts.local ? 'local-fixtures' : 'public-sites',
      formFactor: opts.formFactor,
      cdpMode: opts.cdpMode,
      pharosBin: opts.pharosBin,
      command: `node bench/run_bench.mjs ${process.argv.slice(2).join(' ')}`.trim(),
      host: {
        platform: process.platform,
        arch: process.arch,
        cpus: os.cpus().length,
        nodeVersion: process.version,
        gnuTime: hasGnuTime(),
      },
    },
    summary,
    results,
  };

  fs.mkdirSync(opts.outDir, { recursive: true });
  const latestJsonPath = path.join(opts.outDir, 'latest.json');
  const benchmarkMdPath = path.join(opts.outDir, 'BENCHMARK.md');

  fs.writeFileSync(latestJsonPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  fs.writeFileSync(benchmarkMdPath, renderBenchmarkMarkdown(payload), 'utf8');

  console.log('\n=== Differential Benchmark Summary ===');
  console.log(`Parity Gate (Δ <= ${summary.parityThreshold}): ${summary.parityGateStatus}`);
  console.log(
    `Mean |Δ|: ${fmtNum(summary.overallMeanDelta, ' pts')} | Max |Δ|: ${fmtNum(summary.overallMaxDelta, ' pts')} | Paired scores: ${summary.pairedScoreCount}`
  );
  console.log(
    `Median Speedup: ${fmtNum(summary.timing.speedupMedianX, 'x')} | Median RAM Ratio: ${fmtNum(summary.memory.ramRatioMedianX, 'x')}`
  );
  console.log(`Wrote ${latestJsonPath}`);
  console.log(`Wrote ${benchmarkMdPath}`);

  if (opts.failGate && summary.parityGateStatus === 'FAIL') {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`Benchmark harness error: ${err.stack || err.message}`);
  process.exit(1);
});
