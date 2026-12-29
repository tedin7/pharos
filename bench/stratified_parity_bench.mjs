#!/usr/bin/env node
// Stratified Blind Parity Benchmark: 40 COMPLETELY NEW unseen public sites across 6 verticals
// (Dev/Languages, SPA/Frameworks, SaaS/Docs, News/Editorial, Science/Edu/Gov, E-commerce/Consumer)
// Sequential execution (zero CPU contention): Pharos warm daemon vs Google Lighthouse 13.9.1

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';

const SITES = [
  // Vertical 1: Languages & Dev Tooling (8)
  { cat: 'Dev/Lang', name: 'ruby-lang.org', url: 'https://www.ruby-lang.org/en/' },
  { cat: 'Dev/Lang', name: 'kotlinlang.org', url: 'https://kotlinlang.org/' },
  { cat: 'Dev/Lang', name: 'elixir-lang.org', url: 'https://elixir-lang.org/' },
  { cat: 'Dev/Lang', name: 'haskell.org', url: 'https://www.haskell.org/' },
  { cat: 'Dev/Lang', name: 'lua.org', url: 'https://www.lua.org/' },
  { cat: 'Dev/Lang', name: 'postgresql.org', url: 'https://www.postgresql.org/' },
  { cat: 'Dev/Lang', name: 'duckdb.org', url: 'https://duckdb.org/' },
  { cat: 'Dev/Lang', name: 'git-scm.com', url: 'https://git-scm.com/' },

  // Vertical 2: Modern SPAs & Frameworks (7)
  { cat: 'SPA/Web', name: 'react.dev', url: 'https://react.dev/' },
  { cat: 'SPA/Web', name: 'vite.dev', url: 'https://vite.dev/' },
  { cat: 'SPA/Web', name: 'preactjs.com', url: 'https://preactjs.com/' },
  { cat: 'SPA/Web', name: 'htmx.org', url: 'https://htmx.org/' },
  { cat: 'SPA/Web', name: 'alpinejs.dev', url: 'https://alpinejs.dev/' },
  { cat: 'SPA/Web', name: 'getbootstrap.com', url: 'https://getbootstrap.com/' },
  { cat: 'SPA/Web', name: 'playwright.dev', url: 'https://playwright.dev/' },

  // Vertical 3: SaaS & Cloud Docs (7)
  { cat: 'SaaS/Docs', name: 'web.dev', url: 'https://web.dev/' },
  { cat: 'SaaS/Docs', name: 'kubernetes.io', url: 'https://kubernetes.io/' },
  { cat: 'SaaS/Docs', name: 'prometheus.io', url: 'https://prometheus.io/' },
  { cat: 'SaaS/Docs', name: 'caddyserver.com', url: 'https://caddyserver.com/' },
  { cat: 'SaaS/Docs', name: 'supabase.com', url: 'https://supabase.com/' },
  { cat: 'SaaS/Docs', name: 'fly.io', url: 'https://fly.io/' },
  { cat: 'SaaS/Docs', name: 'letsencrypt.org', url: 'https://letsencrypt.org/' },

  // Vertical 4: News & Editorial (6)
  { cat: 'News/Ed', name: 'ilpost.it', url: 'https://www.ilpost.it/' },
  { cat: 'News/Ed', name: 'npr.org', url: 'https://www.npr.org/' },
  { cat: 'News/Ed', name: 'arstechnica.com', url: 'https://arstechnica.com/' },
  { cat: 'News/Ed', name: 'lwn.net', url: 'https://lwn.net/' },
  { cat: 'News/Ed', name: 'dw.com', url: 'https://www.dw.com/en/' },
  { cat: 'News/Ed', name: 'smashingmag', url: 'https://www.smashingmagazine.com/' },

  // Vertical 5: Science, Edu, Gov & OSS (6)
  { cat: 'Edu/Gov', name: 'debian.org', url: 'https://www.debian.org/' },
  { cat: 'Edu/Gov', name: 'freebsd.org', url: 'https://www.freebsd.org/' },
  { cat: 'Edu/Gov', name: 'gov.uk', url: 'https://www.gov.uk/' },
  { cat: 'Edu/Gov', name: 'arxiv.org', url: 'https://arxiv.org/' },
  { cat: 'Edu/Gov', name: 'gutenberg.org', url: 'https://www.gutenberg.org/' },
  { cat: 'Edu/Gov', name: 'eff.org', url: 'https://www.eff.org/' },

  // Vertical 6: Consumer, E-commerce & Legacy (6)
  { cat: 'Consumer', name: 'blender.org', url: 'https://www.blender.org/' },
  { cat: 'Consumer', name: 'gimp.org', url: 'https://www.gimp.org/' },
  { cat: 'Consumer', name: 'ffmpeg.org', url: 'https://ffmpeg.org/' },
  { cat: 'Consumer', name: 'pypi.org', url: 'https://pypi.org/' },
  { cat: 'Consumer', name: 'paulgraham.com', url: 'https://paulgraham.com/' },
  { cat: 'Consumer', name: 'danluu.com', url: 'https://danluu.com/' },
];

const CHROME = process.env.CHROME_PATH || 'chromium';
const OUT_DIR = '/tmp/pharos-stratified-40';
fs.mkdirSync(OUT_DIR, { recursive: true });

function runTimed(cmd, args, timeout = 90000) {
  const t0 = performance.now();
  const res = spawnSync(cmd, args, {
    encoding: 'utf8',
    timeout,
    env: { ...process.env, CHROME_PATH: CHROME, PHAROS_CHROME: CHROME },
  });
  return { ok: res.status === 0, ms: Math.round(performance.now() - t0) };
}

function readScores(path) {
  if (!fs.existsSync(path)) return null;
  try {
    const j = JSON.parse(fs.readFileSync(path, 'utf8'));
    if (!j.categories) return null;
    const g = k => j.categories?.[k]?.score != null ? Math.round(j.categories[k].score * 100) : null;
    return { perf: g('performance'), a11y: g('accessibility'), bp: g('best-practices'), seo: g('seo') };
  } catch { return null; }
}

function stats(arr) {
  if (!arr.length) return { mean: 0, med: 0, p90: 0, max: 0 };
  const s = [...arr].sort((a, b) => a - b);
  return {
    mean: +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(2),
    med: s[Math.floor(s.length / 2)],
    p90: s[Math.min(s.length - 1, Math.floor(s.length * 0.9))],
    max: s[s.length - 1],
  };
}

const PORT = 9255;
const daemon = spawn('./bin/pharos', ['daemon', '--port', String(PORT)], {
  stdio: ['ignore', 'ignore', 'pipe'],
  env: { ...process.env, CHROME_PATH: CHROME, PHAROS_CHROME: CHROME },
});
await new Promise(resolve => {
  const onData = c => {
    if (c.toString().includes(`ready on 127.0.0.1:${PORT}`)) {
      daemon.stderr.off('data', onData);
      resolve();
    }
  };
  daemon.stderr.on('data', onData);
  setTimeout(resolve, 10000);
});

const rows = [];
console.log('#  | Vertical  | Site               | Pharos (P/A/BP/SEO) | LH 13.9 (P/A/BP/SEO) | Δ(P/A/BP/SEO)     | Pharos ms | LH ms    | Speedup');
console.log('---|-----------|--------------------|---------------------|----------------------|-------------------|-----------|----------|--------');

for (let i = 0; i < SITES.length; i++) {
  const site = SITES[i];
  const slug = `${String(i + 1).padStart(2, '0')}-${site.name.replace(/[^a-z0-9]/gi, '_')}`;
  const pPath = `${OUT_DIR}/${slug}-pharos.json`;
  const lPath = `${OUT_DIR}/${slug}-lh.json`;
  try { fs.unlinkSync(pPath); } catch {}
  try { fs.unlinkSync(lPath); } catch {}

  const pRun = runTimed('./bin/pharos', [site.url, '--browser', '--port', String(PORT), '--runs', '1', '--json-out', pPath], 60000);
  const lRun = runTimed('npx', ['--yes', 'lighthouse', site.url, '--output=json', `--output-path=${lPath}`, '--quiet', '--chrome-flags=--headless=new --no-sandbox --disable-gpu'], 90000);

  const p = readScores(pPath);
  const l = readScores(lPath);
  if (!p || !l || p.perf === null || l.perf === null) {
    console.log(`${String(i + 1).padStart(2)} | ${site.cat.padEnd(9)} | ${site.name.padEnd(18)} | SKIP (phOk=${pRun.ok} lhOk=${lRun.ok})`);
    rows.push({ ...site, skipped: true });
    continue;
  }
  const dp = p.perf - l.perf, da = p.a11y - l.a11y, db = p.bp - l.bp, ds = p.seo - l.seo;
  const spd = +(lRun.ms / Math.max(1, pRun.ms)).toFixed(1);
  rows.push({ ...site, p, l, dp, da, db, ds, pMs: pRun.ms, lMs: lRun.ms, spd });

  const fmt = s => `${String(s.perf).padStart(3)}/${String(s.a11y).padStart(3)}/${String(s.bp).padStart(3)}/${String(s.seo).padStart(3)}`;
  const fd = n => (n >= 0 ? `+${n}` : `${n}`).padStart(3);
  console.log(`${String(i + 1).padStart(2)} | ${site.cat.padEnd(9)} | ${site.name.padEnd(18)} | ${fmt(p).padEnd(19)} | ${fmt(l).padEnd(20)} | ${fd(dp)}/${fd(da)}/${fd(db)}/${fd(ds)} | ${String(pRun.ms).padStart(7)}ms | ${String(lRun.ms).padStart(6)}ms | ${String(spd).padStart(5)}x`);
}
daemon.kill('SIGTERM');

const valid = rows.filter(r => !r.skipped);
const sp = stats(valid.map(r => Math.abs(r.dp)));
const sa = stats(valid.map(r => Math.abs(r.da)));
const sb = stats(valid.map(r => Math.abs(r.db)));
const ss = stats(valid.map(r => Math.abs(r.ds)));
const all = stats(valid.flatMap(r => [Math.abs(r.dp), Math.abs(r.da), Math.abs(r.db), Math.abs(r.ds)]));
const tp = stats(valid.map(r => r.pMs));
const tl = stats(valid.map(r => r.lMs));
const spdS = stats(valid.map(r => r.spd));

console.log(`\n==================== 40-SITE STRATIFIED UNSEEN PARITY (N=${valid.length}, ${valid.length * 4} paired scores) ====================`);
console.log(`  Performance   |Δ|: mean=${sp.mean}  med=${sp.med}  p90=${sp.p90}  max=${sp.max}`);
console.log(`  Accessibility |Δ|: mean=${sa.mean}  med=${sa.med}  p90=${sa.p90}  max=${sa.max}`);
console.log(`  BestPractices |Δ|: mean=${sb.mean}  med=${sb.med}  p90=${sb.p90}  max=${sb.max}`);
console.log(`  SEO           |Δ|: mean=${ss.mean}  med=${ss.med}  p90=${ss.p90}  max=${ss.max}`);
console.log(`  OVERALL       |Δ|: mean=${all.mean}  med=${all.med}  p90=${all.p90}  max=${all.max}`);
console.log(`  Timing           : Pharos med=${tp.med}ms (mean=${tp.mean}ms) vs LH med=${tl.med}ms (mean=${tl.mean}ms) -> med ${spdS.med}x faster (mean ${spdS.mean}x)`);

console.log('\n=== BY VERTICAL ===');
for (const cat of [...new Set(valid.map(r => r.cat))]) {
  const sub = valid.filter(r => r.cat === cat);
  const vp = stats(sub.map(r => Math.abs(r.dp))).mean;
  const va = stats(sub.map(r => Math.abs(r.da))).mean;
  const vb = stats(sub.map(r => Math.abs(r.db))).mean;
  const vs = stats(sub.map(r => Math.abs(r.ds))).mean;
  console.log(`  ${cat.padEnd(10)} (n=${sub.length}): Perf=${vp}  A11y=${va}  BP=${vb}  SEO=${vs}`);
}

fs.writeFileSync(`${OUT_DIR}/summary.json`, JSON.stringify({ validCount: valid.length, sp, sa, sb, ss, all, tp, tl, spdS, rows }, null, 2));
