#!/usr/bin/env node
// Fair, noise-controlled 3-run median head-to-head benchmark:
// Pharos (warm daemon --browser --runs 3) vs Google Lighthouse 13.9.1 (3-run median by Perf score)
// Reports Lighthouse's own 3-run spread alongside Pharos median vs LH median on all 4 categories.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';

const SITES = [
  { name: 'example.com', url: 'https://example.com', seen: true },
  { name: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Lighthouse', seen: true },
  { name: 'rust-lang.org', url: 'https://www.rust-lang.org/', seen: false },
  { name: 'go.dev', url: 'https://go.dev/', seen: false },
  { name: 'ziglang.org', url: 'https://ziglang.org/', seen: false },
  { name: 'python.org', url: 'https://www.python.org/', seen: false },
  { name: 'vuejs.org', url: 'https://vuejs.org/', seen: false },
  { name: 'tailwindcss.com', url: 'https://tailwindcss.com/', seen: false },
  { name: 'httpbin.org', url: 'https://httpbin.org/', seen: false },
  { name: 'docs.rs', url: 'https://docs.rs/', seen: false },
];

const CHROME = process.env.CHROME_PATH || 'chromium';
const OUT_DIR = '/tmp/pharos-median-bench';
fs.mkdirSync(OUT_DIR, { recursive: true });

function readReport(path) {
  if (!fs.existsSync(path)) return null;
  try {
    const j = JSON.parse(fs.readFileSync(path, 'utf8'));
    const g = (k) => (j.categories?.[k]?.score != null ? Math.round(j.categories[k].score * 100) : null);
    const mv = (id) => Math.round(j.audits?.[id]?.numericValue ?? 0);
    return {
      perf: g('performance'),
      a11y: g('accessibility'),
      bp: g('best-practices'),
      seo: g('seo'),
      fcp: mv('first-contentful-paint'),
      lcp: mv('largest-contentful-paint'),
      tbt: mv('total-blocking-time'),
      cls: +(j.audits?.['cumulative-layout-shift']?.numericValue ?? 0).toFixed(3),
    };
  } catch {
    return null;
  }
}

function stats(arr) {
  const s = [...arr].sort((a, b) => a - b);
  return {
    mean: +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(2),
    med: s[Math.floor(s.length / 2)],
    p90: s[Math.min(s.length - 1, Math.floor(s.length * 0.9))],
    max: s[s.length - 1],
  };
}

const PORT = 9246;
let dBuf = '';
const daemon = spawn('./bin/pharos', ['daemon', '--port', String(PORT)], {
  stdio: ['ignore', 'ignore', 'pipe'],
  env: { ...process.env, CHROME_PATH: CHROME, PHAROS_CHROME: CHROME },
});
daemon.stderr.on('data', (d) => { dBuf += d.toString(); });
await new Promise((r) => {
  const iv = setInterval(() => { if (dBuf.includes('ready on')) { clearInterval(iv); r(); } }, 50);
  setTimeout(() => { clearInterval(iv); r(); }, 10000);
});

console.log('Site             | Pharos med (P/A/BP/SEO) | LH med (P/A/BP/SEO) | LH Perf 3-runs | Δ(P/A/BP/SEO)     | PH 3-run | LH 3-run | Speedup');
console.log('-----------------|-------------------------|---------------------|----------------|-------------------|----------|----------|--------');

const rows = [];
for (let i = 0; i < SITES.length; i++) {
  const site = SITES[i];
  const slug = `${String(i + 1).padStart(2, '0')}-${site.name.replace(/[^a-z0-9]/gi, '_')}`;

  // Run Pharos --runs 3 (median selected natively by Pharos)
  const pPath = `${OUT_DIR}/${slug}-pharos.json`;
  try { fs.unlinkSync(pPath); } catch {}
  const pt0 = performance.now();
  spawnSync('./bin/pharos', [site.url, '--browser', '--port', String(PORT), '--runs', '3', '--json-out', pPath], {
    encoding: 'utf8',
    timeout: 120000,
    env: { ...process.env, CHROME_PATH: CHROME, PHAROS_CHROME: CHROME },
  });
  const pMs = Math.round(performance.now() - pt0);
  const p = readReport(pPath);

  // Run Google Lighthouse 13.9.1 x3 and pick median by Perf score (matching Lighthouse CI)
  const lhRuns = [];
  const lt0 = performance.now();
  for (let r = 1; r <= 3; r++) {
    const lPath = `${OUT_DIR}/${slug}-lh-${r}.json`;
    try { fs.unlinkSync(lPath); } catch {}
    spawnSync('npx', ['--yes', 'lighthouse', site.url, '--output=json', `--output-path=${lPath}`, '--quiet', '--chrome-flags=--headless=new --no-sandbox --disable-gpu'], {
      encoding: 'utf8',
      timeout: 90000,
      env: { ...process.env, CHROME_PATH: CHROME },
    });
    const rep = readReport(lPath);
    if (rep && rep.perf !== null) lhRuns.push(rep);
  }
  const lMs = Math.round(performance.now() - lt0);

  if (!p || p.perf === null || lhRuns.length === 0) {
    console.log(`${site.name.padEnd(16)} | SKIP (p=${!!p}, lhRuns=${lhRuns.length})`);
    continue;
  }

  lhRuns.sort((a, b) => a.perf - b.perf || b.lcp - a.lcp);
  const l = lhRuns[Math.floor(lhRuns.length / 2)];
  const lhSpread = lhRuns.map((x) => x.perf).join('/');
  const lhRange = lhRuns[lhRuns.length - 1].perf - lhRuns[0].perf;

  const dp = p.perf - l.perf;
  const da = p.a11y - l.a11y;
  const db = p.bp - l.bp;
  const ds = p.seo - l.seo;
  const spd = +(lMs / Math.max(1, pMs)).toFixed(1);

  const fmt = (s) => `${String(s.perf).padStart(3)}/${String(s.a11y).padStart(3)}/${String(s.bp).padStart(3)}/${String(s.seo).padStart(3)}`;
  const fd = (n) => (n >= 0 ? `+${n}` : `${n}`).padStart(3);
  console.log(
    `${site.name.padEnd(16)} | ${fmt(p).padEnd(23)} | ${fmt(l).padEnd(19)} | ${lhSpread.padEnd(14)} | ${fd(dp)}/${fd(da)}/${fd(db)}/${fd(ds)} | ${(pMs / 1000).toFixed(1).padStart(6)} s | ${(lMs / 1000).toFixed(1).padStart(6)} s | ${String(spd).padStart(5)}x`
  );
  rows.push({ ...site, p, l, lhRuns, lhRange, dp, da, db, ds, pMs, lMs, spd });
}

daemon.kill('SIGTERM');

const sp = stats(rows.map((r) => Math.abs(r.dp)));
const sa = stats(rows.map((r) => Math.abs(r.da)));
const sb = stats(rows.map((r) => Math.abs(r.db)));
const ss = stats(rows.map((r) => Math.abs(r.ds)));
const all = stats(rows.flatMap((r) => [Math.abs(r.dp), Math.abs(r.da), Math.abs(r.db), Math.abs(r.ds)]));
const lhNoise = stats(rows.map((r) => r.lhRange));
const spdS = stats(rows.map((r) => r.spd));

console.log(`\n=== 3-RUN MEDIAN HEAD-TO-HEAD SUMMARY (N=${rows.length} sites, ${rows.length * 4} paired scores) ===`);
console.log(`  Perf |Δ|  : mean=${sp.mean} med=${sp.med} p90=${sp.p90} max=${sp.max}  (LH own 3-run spread: mean=${lhNoise.mean} max=${lhNoise.max})`);
console.log(`  A11y |Δ|  : mean=${sa.mean} med=${sa.med} p90=${sa.p90} max=${sa.max}`);
console.log(`  BP   |Δ|  : mean=${sb.mean} med=${sb.med} p90=${sb.p90} max=${sb.max}`);
console.log(`  SEO  |Δ|  : mean=${ss.mean} med=${ss.med} p90=${ss.p90} max=${ss.max}`);
console.log(`  OVERALL   : mean=${all.mean} med=${all.med} p90=${all.p90} max=${all.max}`);
console.log(`  Speedup   : median=${spdS.med}x (mean=${spdS.mean}x)`);
fs.writeFileSync(`${OUT_DIR}/summary.json`, JSON.stringify({ rows, sp, sa, sb, ss, all, lhNoise, spdS }, null, 2));
