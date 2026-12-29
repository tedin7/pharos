#!/usr/bin/env node
// Blind 30-site head-to-head differential benchmark:
// Pharos (warm daemon --browser --runs 1) vs Google Lighthouse 13.9.1
// Sequential execution (zero CPU contention), reporting EVERY site + unseen-only stats + top audit discrepancies.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';

const SITES = [
  // 4 previously seen calibration sites
  { name: 'example.com', url: 'https://example.com', seen: true },
  { name: 'Hacker News', url: 'https://news.ycombinator.com', seen: true },
  { name: 'MDN', url: 'https://developer.mozilla.org/en-US/', seen: true },
  { name: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Lighthouse', seen: true },
  // 26 COMPLETELY UNSEEN diverse public sites
  { name: 'rust-lang.org', url: 'https://www.rust-lang.org/', seen: false },
  { name: 'go.dev', url: 'https://go.dev/', seen: false },
  { name: 'ziglang.org', url: 'https://ziglang.org/', seen: false },
  { name: 'python.org', url: 'https://www.python.org/', seen: false },
  { name: 'nodejs.org', url: 'https://nodejs.org/en', seen: false },
  { name: 'vuejs.org', url: 'https://vuejs.org/', seen: false },
  { name: 'svelte.dev', url: 'https://svelte.dev/', seen: false },
  { name: 'astro.build', url: 'https://astro.build/', seen: false },
  { name: 'tailwindcss.com', url: 'https://tailwindcss.com/', seen: false },
  { name: 'sqlite.org', url: 'https://sqlite.org/', seen: false },
  { name: 'kernel.org', url: 'https://www.kernel.org/', seen: false },
  { name: 'gnu.org', url: 'https://www.gnu.org/', seen: false },
  { name: 'w3.org', url: 'https://www.w3.org/', seen: false },
  { name: 'bbc.com', url: 'https://www.bbc.com/', seen: false },
  { name: 'theguardian.com', url: 'https://www.theguardian.com/international', seen: false },
  { name: 'ansa.it', url: 'https://www.ansa.it/', seen: false },
  { name: 'repubblica.it', url: 'https://www.repubblica.it/', seen: false },
  { name: 'stackoverflow.com', url: 'https://stackoverflow.com/questions', seen: false },
  { name: 'github.com/explore', url: 'https://github.com/explore', seen: false },
  { name: 'lobste.rs', url: 'https://lobste.rs/', seen: false },
  { name: 'httpbin.org', url: 'https://httpbin.org/', seen: false },
  { name: 'openstreetmap.org', url: 'https://www.openstreetmap.org/about', seen: false },
  { name: 'cloudflare.com', url: 'https://www.cloudflare.com/', seen: false },
  { name: 'stripe.com/docs', url: 'https://docs.stripe.com/', seen: false },
  { name: 'npmjs.com', url: 'https://www.npmjs.com/', seen: false },
  { name: 'docs.rs', url: 'https://docs.rs/', seen: false },
];

const CHROME = process.env.CHROME_PATH || 'chromium';
const OUT_DIR = '/tmp/pharos-large-bench';
fs.mkdirSync(OUT_DIR, { recursive: true });

function runTimed(cmd, args, timeout = 90000) {
  const t0 = performance.now();
  const res = spawnSync('/usr/bin/time', ['-f', 'RSS_KB=%M', cmd, ...args], {
    encoding: 'utf8',
    timeout,
    env: { ...process.env, CHROME_PATH: CHROME, PHAROS_CHROME: CHROME },
  });
  const ms = Math.round(performance.now() - t0);
  const m = (res.stderr || '').match(/RSS_KB=(\d+)/);
  const rssMb = m ? +(Number(m[1]) / 1024).toFixed(1) : null;
  return { ok: res.status === 0, status: res.status, ms, rssMb, stderr: (res.stderr || '').slice(-200) };
}

function readScores(path) {
  if (!fs.existsSync(path)) return null;
  try {
    const j = JSON.parse(fs.readFileSync(path, 'utf8'));
    if (!j.categories) return null;
    const g = (k) => (j.categories?.[k]?.score != null ? Math.round(j.categories[k].score * 100) : null);
    const mv = (id) => Math.round(j.audits?.[id]?.numericValue ?? -1);
    return {
      perf: g('performance'),
      a11y: g('accessibility'),
      bp: g('best-practices'),
      seo: g('seo'),
      fcp: mv('first-contentful-paint'),
      lcp: mv('largest-contentful-paint'),
      tbt: mv('total-blocking-time'),
      raw: j,
    };
  } catch {
    return null;
  }
}

function stats(arr) {
  if (!arr.length) return { mean: 0, median: 0, p90: 0, max: 0 };
  const s = [...arr].sort((a, b) => a - b);
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  const median = s[Math.floor(s.length / 2)];
  const p90 = s[Math.min(s.length - 1, Math.floor(s.length * 0.9))];
  return { mean: +mean.toFixed(2), median, p90, max: s[s.length - 1] };
}

// Start warm Pharos daemon
const PORT = 9231;
const daemon = spawn('./bin/pharos', ['daemon', '--port', String(PORT)], {
  stdio: ['ignore', 'ignore', 'pipe'],
  env: { ...process.env, CHROME_PATH: CHROME, PHAROS_CHROME: CHROME },
});
await new Promise((resolve) => {
  const onData = (c) => {
    const s = c.toString();
    if (s.includes(`ready on 127.0.0.1:${PORT}`)) {
      console.log(`[daemon] ${s.trim()}`);
      daemon.stderr.off('data', onData);
      resolve();
    }
  };
  daemon.stderr.on('data', onData);
  setTimeout(resolve, 8000);
});

const rows = [];
const auditMismatchCounts = new Map(); // auditId -> { count, phPassLhFail, phFailLhPass, phNaLhScored, phScoredLhNa }

console.log('\n#  | Site                 | Seen | Pharos (P/A/BP/SEO) | LH 13.9 (P/A/BP/SEO) | Δ(P/A/BP/SEO)     | Pharos ms | LH ms    | Speedup');
console.log('---|----------------------|------|---------------------|----------------------|-------------------|-----------|----------|--------');

for (let idx = 0; idx < SITES.length; idx++) {
  const site = SITES[idx];
  const slug = `${String(idx + 1).padStart(2, '0')}-${site.name.replace(/[^a-z0-9]/gi, '_')}`;
  const pPath = `${OUT_DIR}/${slug}-pharos.json`;
  const lPath = `${OUT_DIR}/${slug}-lh.json`;
  try { fs.unlinkSync(pPath); } catch {}
  try { fs.unlinkSync(lPath); } catch {}

  const pRun = runTimed('./bin/pharos', [site.url, '--browser', '--port', String(PORT), '--runs', '1', '--json-out', pPath], 60000);
  const lRun = runTimed('npx', ['--yes', 'lighthouse', site.url, '--output=json', `--output-path=${lPath}`, '--quiet', '--chrome-flags=--headless=new --no-sandbox --disable-gpu'], 90000);

  const p = readScores(pPath);
  const l = readScores(lPath);

  if (!p || !l || p.perf === null || l.perf === null) {
    console.log(`${String(idx + 1).padStart(2)} | ${site.name.padEnd(20)} | ${site.seen ? 'seen' : 'NEW '} | SKIP (phOk=${pRun.ok} lhOk=${lRun.ok} p=${!!p} l=${!!l})`);
    rows.push({ ...site, skipped: true, pOk: pRun.ok, lOk: lRun.ok });
    continue;
  }

  const dp = p.perf - l.perf;
  const da = p.a11y - l.a11y;
  const db = p.bp - l.bp;
  const ds = p.seo - l.seo;
  const spd = +(lRun.ms / Math.max(1, pRun.ms)).toFixed(1);

  const fmt = (s) => `${String(s.perf).padStart(3)}/${String(s.a11y).padStart(3)}/${String(s.bp).padStart(3)}/${String(s.seo).padStart(3)}`;
  const fmtd = (n) => (n >= 0 ? `+${n}` : `${n}`).padStart(3);
  console.log(
    `${String(idx + 1).padStart(2)} | ${site.name.padEnd(20)} | ${site.seen ? 'seen' : 'NEW '} | ${fmt(p).padEnd(19)} | ${fmt(l).padEnd(20)} | ${fmtd(dp)}/${fmtd(da)}/${fmtd(db)}/${fmtd(ds)} | ${String(pRun.ms).padStart(7)}ms | ${String(lRun.ms).padStart(6)}ms | ${String(spd).padStart(5)}x`
  );

  // Track exact audit-level mismatches on A11y/BP/SEO
  for (const cat of ['accessibility', 'best-practices', 'seo']) {
    const lRefs = new Map((l.raw.categories?.[cat]?.auditRefs || []).filter(r => r.weight > 0).map(r => [r.id, r.weight]));
    const pRefs = new Map((p.raw.categories?.[cat]?.auditRefs || []).filter(r => r.weight > 0).map(r => [r.id, r.weight]));
    for (const id of new Set([...lRefs.keys(), ...pRefs.keys()])) {
      const pa = p.raw.audits?.[id];
      const la = l.raw.audits?.[id];
      const pS = (pa && pa.score !== null && pa.scoreDisplayMode !== 'notApplicable' && pa.scoreDisplayMode !== 'informative') ? pa.score : null;
      const lS = (la && la.score !== null && la.scoreDisplayMode !== 'notApplicable' && la.scoreDisplayMode !== 'informative') ? la.score : null;
      if (pS !== lS) {
        const key = `${cat}:${id}`;
        if (!auditMismatchCounts.has(key)) {
          auditMismatchCounts.set(key, { key, total: 0, ph1Lh0: 0, ph0Lh1: 0, phNaLhScored: 0, phScoredLhNa: 0, samples: [] });
        }
        const rec = auditMismatchCounts.get(key);
        rec.total++;
        if (pS === 1 && lS === 0) rec.ph1Lh0++;
        else if (pS === 0 && lS === 1) rec.ph0Lh1++;
        else if (pS === null && lS !== null) rec.phNaLhScored++;
        else if (pS !== null && lS === null) rec.phScoredLhNa++;
        if (rec.samples.length < 4) rec.samples.push(`${site.name}(P=${pS},L=${lS})`);
      }
    }
  }

  rows.push({
    name: site.name,
    url: site.url,
    seen: site.seen,
    skipped: false,
    p: { perf: p.perf, a11y: p.a11y, bp: p.bp, seo: p.seo, fcp: p.fcp, lcp: p.lcp, tbt: p.tbt, ms: pRun.ms, rssMb: pRun.rssMb },
    l: { perf: l.perf, a11y: l.a11y, bp: l.bp, seo: l.seo, fcp: l.fcp, lcp: l.lcp, tbt: l.tbt, ms: lRun.ms, rssMb: lRun.rssMb },
    delta: { perf: dp, a11y: da, bp: db, seo: ds },
    speedup: spd,
  });
}

spawnSync('./bin/pharos', ['daemon', '--stop', '--port', String(PORT)]);
daemon.kill();

const valid = rows.filter(r => !r.skipped);
const unseen = valid.filter(r => !r.seen);

function printSummary(label, list) {
  const ap = stats(list.map(r => Math.abs(r.delta.perf)));
  const aa = stats(list.map(r => Math.abs(r.delta.a11y)));
  const ab = stats(list.map(r => Math.abs(r.delta.bp)));
  const as = stats(list.map(r => Math.abs(r.delta.seo)));
  const allAbs = list.flatMap(r => [Math.abs(r.delta.perf), Math.abs(r.delta.a11y), Math.abs(r.delta.bp), Math.abs(r.delta.seo)]);
  const overall = stats(allAbs);
  const spds = stats(list.map(r => r.speedup));
  const pMs = stats(list.map(r => r.p.ms));
  const lMs = stats(list.map(r => r.l.ms));

  console.log(`\n==================== ${label} (N=${list.length} sites, ${allAbs.length} paired scores) ====================`);
  console.log(`  Performance   |Δ|: mean=${ap.mean}  median=${ap.median}  p90=${ap.p90}  max=${ap.max}`);
  console.log(`  Accessibility |Δ|: mean=${aa.mean}  median=${aa.median}  p90=${aa.p90}  max=${aa.max}`);
  console.log(`  BestPractices |Δ|: mean=${ab.mean}  median=${ab.median}  p90=${ab.p90}  max=${ab.max}`);
  console.log(`  SEO           |Δ|: mean=${as.mean}  median=${as.median}  p90=${as.p90}  max=${as.max}`);
  console.log(`  OVERALL       |Δ|: mean=${overall.mean}  median=${overall.median}  p90=${overall.p90}  max=${overall.max}`);
  console.log(`  Timing           : Pharos median=${pMs.median}ms (mean=${pMs.mean}ms) vs LH median=${lMs.median}ms (mean=${lMs.mean}ms) -> median ${spds.median}x faster (mean ${spds.mean}x)`);
}

printSummary('ALL VALID SITES', valid);
printSummary('STRICTLY UNSEEN SITES ONLY', unseen);

console.log('\n==================== TOP 15 AUDIT-LEVEL MISMATCHES ACROSS ALL SITES ====================');
const topMismatches = [...auditMismatchCounts.values()].sort((a, b) => b.total - a.total).slice(0, 15);
for (const m of topMismatches) {
  console.log(`  ${m.key.padEnd(40)} total=${String(m.total).padStart(2)} | P=1/L=0:${m.ph1Lh0} P=0/L=1:${m.ph0Lh1} P=NA/L=sc:${m.phNaLhScored} P=sc/L=NA:${m.phScoredLhNa} | ${m.samples.join(', ')}`);
}

fs.writeFileSync(`${OUT_DIR}/summary.json`, JSON.stringify({ rows, topMismatches }, null, 2));
console.log(`\nSaved detailed results to ${OUT_DIR}/summary.json`);
