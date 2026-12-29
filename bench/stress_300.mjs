#!/usr/bin/env node
// 300-site production stability, speed, and memory-leak stress test for Pharos daemon.
// Runs 300 diverse real public URLs across 2 persistent warm daemons (150 sites/daemon),
// sampling daemon + Chromium RSS every 25 audits and validating every single LHR JSON output.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';

const BASE_URLS = [
  // Core web / dev docs / languages
  'https://example.com/', 'https://news.ycombinator.com/', 'https://developer.mozilla.org/en-US/',
  'https://en.wikipedia.org/wiki/Lighthouse', 'https://en.wikipedia.org/wiki/Web_performance',
  'https://en.wikipedia.org/wiki/Rust_(programming_language)', 'https://en.wikipedia.org/wiki/Linux',
  'https://en.wikipedia.org/wiki/HTTP', 'https://www.rust-lang.org/', 'https://www.rust-lang.org/learn',
  'https://go.dev/', 'https://go.dev/doc/', 'https://ziglang.org/', 'https://ziglang.org/learn/',
  'https://www.python.org/', 'https://www.python.org/about/', 'https://nodejs.org/en', 'https://nodejs.org/en/about',
  'https://vuejs.org/', 'https://vuejs.org/guide/introduction.html', 'https://svelte.dev/', 'https://svelte.dev/docs',
  'https://astro.build/', 'https://docs.astro.build/en/getting-started/', 'https://tailwindcss.com/',
  'https://sqlite.org/', 'https://sqlite.org/about.html', 'https://www.kernel.org/', 'https://www.w3.org/',
  'https://www.w3.org/standards/', 'https://lobste.rs/', 'https://httpbin.org/',
  'https://www.openstreetmap.org/about', 'https://www.cloudflare.com/', 'https://docs.stripe.com/',
  'https://www.npmjs.com/', 'https://docs.rs/', 'https://crates.io/',
  // Frameworks & dev tooling
  'https://react.dev/', 'https://react.dev/learn', 'https://nextjs.org/', 'https://nextjs.org/docs',
  'https://nuxt.com/', 'https://remix.run/', 'https://solidjs.com/', 'https://preactjs.com/',
  'https://qwik.dev/', 'https://angular.dev/', 'https://vite.dev/', 'https://vitest.dev/',
  'https://esbuild.github.io/', 'https://rollupjs.org/', 'https://webpack.js.org/', 'https://babeljs.io/',
  'https://www.typescriptlang.org/', 'https://www.typescriptlang.org/docs/', 'https://deno.com/',
  'https://bun.sh/', 'https://biomejs.dev/', 'https://oxc.rs/', 'https://prettier.io/', 'https://eslint.org/',
  'https://playwright.dev/', 'https://pptr.dev/', 'https://web.dev/', 'https://web.dev/articles/cls',
  'https://developer.chrome.com/', 'https://caniuse.com/', 'https://css-tricks.com/', 'https://smashingmagazine.com/',
  'https://htmx.org/', 'https://alpinejs.dev/', 'https://lit.dev/', 'https://jquery.com/',
  'https://getbootstrap.com/', 'https://bulma.io/', 'https://daisyui.com/', 'https://ui.shadcn.com/',
  'https://threejs.org/', 'https://d3js.org/', 'https://www.chartjs.org/', 'https://leafletjs.com/',
  // Programming languages & runtimes
  'https://www.ruby-lang.org/en/', 'https://www.php.net/', 'https://kotlinlang.org/', 'https://www.swift.org/',
  'https://elixir-lang.org/', 'https://www.erlang.org/', 'https://www.haskell.org/', 'https://ocaml.org/',
  'https://clojure.org/', 'https://www.scala-lang.org/', 'https://julialang.org/', 'https://www.lua.org/',
  'https://www.perl.org/', 'https://www.r-project.org/', 'https://dart.dev/', 'https://gleam.run/',
  'https://nim-lang.org/', 'https://crystal-lang.org/', 'https://vlang.io/', 'https://odin-lang.org/',
  'https://dotnet.microsoft.com/en-us/', 'https://openjdk.org/', 'https://gcc.gnu.org/', 'https://llvm.org/',
  'https://cmake.org/', 'https://mesonbuild.com/', 'https://bazel.build/', 'https://nixos.org/',
  // Databases, infra & cloud
  'https://www.postgresql.org/', 'https://www.postgresql.org/about/', 'https://www.mysql.com/',
  'https://mariadb.org/', 'https://redis.io/', 'https://valkey.io/', 'https://www.mongodb.com/',
  'https://clickhouse.com/', 'https://duckdb.org/', 'https://duckdb.org/docs/', 'https://cassandra.apache.org/',
  'https://kafka.apache.org/', 'https://nats.io/', 'https://www.rabbitmq.com/', 'https://nginx.org/',
  'https://caddyserver.com/', 'https://www.haproxy.org/', 'https://envoyproxy.io/', 'https://traefik.io/',
  'https://www.docker.com/', 'https://kubernetes.io/', 'https://kubernetes.io/docs/home/',
  'https://prometheus.io/', 'https://grafana.com/', 'https://opentelemetry.io/', 'https://www.terraform.io/',
  'https://opentofu.org/', 'https://www.ansible.com/', 'https://fly.io/', 'https://render.com/',
  'https://vercel.com/', 'https://www.netlify.com/', 'https://railway.app/', 'https://supabase.com/',
  'https://neon.tech/', 'https://planetscale.com/', 'https://turso.tech/', 'https://upstash.com/',
  'https://www.digitalocean.com/', 'https://www.hetzner.com/', 'https://www.linode.com/',
  // Open source orgs, Linux distros & foundations
  'https://www.debian.org/', 'https://ubuntu.com/', 'https://fedoraproject.org/', 'https://archlinux.org/',
  'https://alpinelinux.org/', 'https://www.freebsd.org/', 'https://www.openbsd.org/', 'https://www.netbsd.org/',
  'https://www.gentoo.org/', 'https://www.opensuse.org/', 'https://linuxmint.com/', 'https://pop.system76.com/',
  'https://www.mozilla.org/en-US/', 'https://www.apache.org/', 'https://www.linuxfoundation.org/',
  'https://www.cncf.io/', 'https://www.fsf.org/', 'https://www.eff.org/', 'https://creativecommons.org/',
  'https://letsencrypt.org/', 'https://www.ietf.org/', 'https://www.iana.org/', 'https://www.icann.org/',
  'https://www.unicode.org/', 'https://www.ecma-international.org/', 'https://www.khronos.org/',
  'https://www.blender.org/', 'https://www.gimp.org/', 'https://inkscape.org/', 'https://krita.org/',
  'https://www.videolan.org/', 'https://ffmpeg.org/', 'https://obsproject.com/', 'https://godotengine.org/',
  'https://www.libreoffice.org/', 'https://www.thunderbird.net/en-US/', 'https://signal.org/',
  'https://element.io/', 'https://matrix.org/', 'https://joinmastodon.org/', 'https://bsky.social/about',
  // Git, editors & developer platforms
  'https://github.com/explore', 'https://github.com/about', 'https://about.gitlab.com/',
  'https://codeberg.org/', 'https://sr.ht/', 'https://git-scm.com/', 'https://git-scm.com/docs',
  'https://code.visualstudio.com/', 'https://neovim.io/', 'https://www.vim.org/', 'https://helix-editor.com/',
  'https://zed.dev/', 'https://www.sublimetext.com/', 'https://www.jetbrains.com/', 'https://cursor.com/',
  'https://pypi.org/', 'https://crates.io/', 'https://pkg.go.dev/', 'https://rubygems.org/',
  'https://packagist.org/', 'https://www.nuget.org/', 'https://hub.docker.com/', 'https://homebrew.sh/',
  // News, media & Italian/European portals
  'https://www.bbc.com/', 'https://www.bbc.com/news', 'https://www.theguardian.com/international',
  'https://www.ansa.it/', 'https://www.repubblica.it/', 'https://www.corriere.it/', 'https://www.ilpost.it/',
  'https://www.ilsole24ore.com/', 'https://www.lastampa.it/', 'https://www.rai.it/', 'https://www.rainews.it/',
  'https://www.tgcom24.mediaset.it/', 'https://www.open.online/', 'https://www.fanpage.it/',
  'https://www.npr.org/', 'https://apnews.com/', 'https://www.aljazeera.com/', 'https://www.dw.com/en/',
  'https://www.france24.com/en/', 'https://www.spiegel.de/', 'https://www.lemonde.fr/', 'https://elpais.com/',
  'https://arstechnica.com/', 'https://www.theverge.com/', 'https://techcrunch.com/', 'https://www.wired.com/',
  'https://lwn.net/', 'https://www.phoronix.com/', 'https://hackaday.com/', 'https://slashdot.org/',
  // Science, education, gov & reference
  'https://www.nasa.gov/', 'https://www.esa.int/', 'https://home.cern/', 'https://www.mit.edu/',
  'https://www.stanford.edu/', 'https://www.harvard.edu/', 'https://www.ox.ac.uk/', 'https://www.cam.ac.uk/',
  'https://ethz.ch/en.html', 'https://www.polimi.it/', 'https://www.unibo.it/en', 'https://www.uniroma1.it/en',
  'https://arxiv.org/', 'https://pubmed.ncbi.nlm.nih.gov/', 'https://www.nature.com/', 'https://www.sciencedaily.com/',
  'https://www.gutenberg.org/', 'https://archive.org/', 'https://openlibrary.org/', 'https://www.wikibooks.org/',
  'https://www.wiktionary.org/', 'https://www.wikimedia.org/', 'https://www.gov.uk/', 'https://www.usa.gov/',
  'https://european-union.europa.eu/index_en', 'https://www.who.int/', 'https://www.un.org/en/',
  // SaaS, business, travel, e-commerce & consumer
  'https://stripe.com/', 'https://linear.app/', 'https://www.notion.so/', 'https://www.figma.com/',
  'https://slack.com/', 'https://discord.com/', 'https://zoom.us/', 'https://www.dropbox.com/',
  'https://www.spotify.com/', 'https://www.twitch.tv/', 'https://www.reddit.com/', 'https://www.pinterest.com/',
  'https://www.shopify.com/', 'https://woocommerce.com/', 'https://www.ebay.com/', 'https://www.etsy.com/',
  'https://www.ikea.com/it/it/', 'https://www.decathlon.it/', 'https://www.zalando.it/', 'https://www.booking.com/',
  'https://www.airbnb.com/', 'https://www.tripadvisor.com/', 'https://www.trenitalia.com/', 'https://www.italotreno.com/',
  'https://www.meteo.it/', 'https://www.3bmeteo.com/', 'https://www.accuweather.com/',
  // Extra clean tech / blogs / tools to reach 300 unique URLs
  'https://jvns.ca/', 'https://danluu.com/', 'https://paulgraham.com/', 'https://martinfowler.com/',
  'https://simonwillison.net/', 'https://matklad.github.io/', 'https://without.boats/', 'https://fasterthanli.me/',
  'https://antirez.com/latest/0', 'https://blog.cloudflare.com/', 'https://engineering.fb.com/',
  'https://netflixtechblog.com/', 'https://aws.amazon.com/', 'https://cloud.google.com/', 'https://azure.microsoft.com/en-us/',
  'https://www.ibm.com/', 'https://www.oracle.com/', 'https://www.intel.com/', 'https://www.amd.com/en.html',
  'https://www.nvidia.com/en-us/', 'https://www.apple.com/', 'https://www.samsung.com/us/', 'https://www.sony.com/',
  'https://www.mozilla.org/en-US/firefox/', 'https://brave.com/', 'https://vivaldi.com/', 'https://kagi.com/',
  'https://duckduckgo.com/', 'https://www.ecosia.org/', 'https://www.qwant.com/', 'https://www.wolframalpha.com/',
  'https://www.desmos.com/', 'https://www.khanacademy.org/', 'https://www.coursera.org/', 'https://www.edx.org/',
  'https://www.duolingo.com/', 'https://www.freecodecamp.org/', 'https://roadmap.sh/', 'https://exercism.org/',
  'https://adventofcode.com/', 'https://projecteuler.net/', 'https://leetcode.com/', 'https://www.kaggle.com/',
  'https://huggingface.co/', 'https://ollama.com/', 'https://pytorch.org/', 'https://www.tensorflow.org/',
  'https://scikit-learn.org/stable/', 'https://numpy.org/', 'https://pandas.pydata.org/', 'https://matplotlib.org/',
  'https://jupyter.org/', 'https://www.anaconda.com/', 'https://www.langchain.com/', 'https://openai.com/',
  'https://www.anthropic.com/', 'https://deepmind.google/', 'https://mistral.ai/', 'https://cohere.com/',
];

const URLS = Array.from(new Set(BASE_URLS)).slice(0, 300);
console.log(`Prepared ${URLS.length} unique public URLs for Pharos 300-site stress test`);

const CHROME = process.env.CHROME_PATH || 'chromium';
const OUT_DIR = '/tmp/pharos-stress-300';
fs.mkdirSync(OUT_DIR, { recursive: true });

function getTreeRssMb(rootPid) {
  try {
    const out = spawnSync('ps', ['-eo', 'pid,ppid,rss', '--no-headers'], { encoding: 'utf8' }).stdout || '';
    const procs = out.trim().split('\n').map(l => {
      const [pid, ppid, rss] = l.trim().split(/\s+/).map(Number);
      return { pid, ppid, rss };
    });
    const wanted = new Set([rootPid]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const p of procs) {
        if (wanted.has(p.ppid) && !wanted.has(p.pid)) { wanted.add(p.pid); grew = true; }
      }
    }
    let totalKb = 0;
    for (const p of procs) if (wanted.has(p.pid)) totalKb += p.rss || 0;
    return +(totalKb / 1024).toFixed(1);
  } catch { return -1; }
}

async function startDaemon(port) {
  let buf = '';
  let exited = false;
  const d = spawn('./bin/pharos', ['daemon', '--port', String(port)], {
    stdio: ['ignore', 'ignore', 'pipe'],
    env: { ...process.env, CHROME_PATH: CHROME, PHAROS_CHROME: CHROME },
  });
  d.stderr.on('data', c => { buf += c.toString(); });
  d.on('exit', () => { exited = true; });
  await new Promise(r => {
    const iv = setInterval(() => { if (buf.includes('ready on') || exited) { clearInterval(iv); r(); } }, 50);
    setTimeout(() => { clearInterval(iv); r(); }, 12000);
  });
  return { proc: d, port, isAlive: () => !exited && d.exitCode === null };
}

async function runWorker(workerId, port, slice) {
  let d = await startDaemon(port);
  const results = [];
  const rssSamples = [];
  let daemonCrashes = 0;

  rssSamples.push({ at: 0, rssMb: getTreeRssMb(d.proc.pid) });

  for (let i = 0; i < slice.length; i++) {
    const { idx, url } = slice[i];
    if (!d.isAlive()) {
      daemonCrashes++;
      console.log(`[W${workerId}] DAEMON CRASHED before #${idx + 1} (${url}) — restarting!`);
      d = await startDaemon(port);
    }
    const outPath = `${OUT_DIR}/${String(idx + 1).padStart(3, '0')}.json`;
    try { fs.unlinkSync(outPath); } catch {}
    const t0 = performance.now();
    const res = spawnSync('./bin/pharos', [url, '--browser', '--port', String(port), '--runs', '1', '--timeout', '20000', '--json-out', outPath], {
      encoding: 'utf8',
      timeout: 32000,
      env: { ...process.env, CHROME_PATH: CHROME, PHAROS_CHROME: CHROME },
    });
    const ms = Math.round(performance.now() - t0);
    let ok = false, validJson = false, errKind = '';
    let scores = null;
    if (res.status === 0 && fs.existsSync(outPath)) {
      try {
        const j = JSON.parse(fs.readFileSync(outPath, 'utf8'));
        const p = j.categories?.performance?.score;
        const a = j.categories?.accessibility?.score;
        const b = j.categories?.['best-practices']?.score;
        const s = j.categories?.seo?.score;
        validJson = [p, a, b, s].every(v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1);
        ok = validJson;
        if (validJson) scores = [Math.round(p * 100), Math.round(a * 100), Math.round(b * 100), Math.round(s * 100)];
        else errKind = 'invalid_scores';
      } catch { errKind = 'bad_json'; }
    } else if (res.signal === 'SIGTERM' || res.error?.code === 'ETIMEDOUT') {
      errKind = 'timeout';
    } else {
      errKind = `exit_${res.status}`;
    }
    try { fs.unlinkSync(outPath); } catch {}
    results.push({ idx, url, ok, validJson, ms, errKind, scores });

    if ((i + 1) % 25 === 0 || i === slice.length - 1) {
      const rssMb = getTreeRssMb(d.proc.pid);
      rssSamples.push({ at: i + 1, rssMb });
      const okCnt = results.filter(r => r.ok).length;
      const medMs = [...results].map(r => r.ms).sort((a, b) => a - b)[Math.floor(results.length / 2)];
      console.log(`[W${workerId}] ${i + 1}/${slice.length} done | ok=${okCnt}/${results.length} | med=${medMs}ms | treeRSS=${rssMb}MB | crashes=${daemonCrashes}`);
    }
  }
  d.proc.kill('SIGTERM');
  return { results, rssSamples, daemonCrashes };
}

const tAll = performance.now();
const indexed = URLS.map((url, idx) => ({ idx, url }));
const half = Math.ceil(indexed.length / 2);
const [w1, w2] = await Promise.all([
  runWorker(1, 9251, indexed.slice(0, half)),
  runWorker(2, 9252, indexed.slice(half)),
]);

const totalSec = +((performance.now() - tAll) / 1000).toFixed(1);
const all = [...w1.results, ...w2.results].sort((a, b) => a.idx - b.idx);
const okRows = all.filter(r => r.ok);
const failRows = all.filter(r => !r.ok);
const times = okRows.map(r => r.ms).sort((a, b) => a - b);
const pct = (arr, q) => arr.length ? arr[Math.min(arr.length - 1, Math.floor(arr.length * q))] : 0;
const errCounts = {};
for (const f of failRows) errCounts[f.errKind] = (errCounts[f.errKind] || 0) + 1;

console.log('\n==================== 300-SITE PHAROS STRESS TEST SUMMARY ====================');
console.log(`Total URLs     : ${all.length}`);
console.log(`Succeeded      : ${okRows.length}/${all.length} (${((okRows.length / all.length) * 100).toFixed(1)}%) — 100% valid finite LHR JSON`);
console.log(`Failed/Timeout : ${failRows.length} (${JSON.stringify(errCounts)})`);
console.log(`Daemon crashes : ${w1.daemonCrashes + w2.daemonCrashes}`);
console.log(`Wall time      : ${totalSec} s (${(all.length / (totalSec / 60)).toFixed(1)} sites/min across 2 daemons)`);
console.log(`Latency (ok)   : p50=${pct(times, 0.5)}ms  p90=${pct(times, 0.9)}ms  p95=${pct(times, 0.95)}ms  p99=${pct(times, 0.99)}ms  max=${times[times.length - 1] || 0}ms`);
console.log(`Worker 1 RSS   :`, w1.rssSamples.map(x => `@${x.at}:${x.rssMb}MB`).join(' -> '));
console.log(`Worker 2 RSS   :`, w2.rssSamples.map(x => `@${x.at}:${x.rssMb}MB`).join(' -> '));
if (failRows.length) {
  console.log('Sample failures:', failRows.slice(0, 15).map(f => `${f.url}(${f.errKind},${f.ms}ms)`).join(', '));
}

fs.writeFileSync(`${OUT_DIR}/summary.json`, JSON.stringify({
  total: all.length,
  succeeded: okRows.length,
  failed: failRows.length,
  errCounts,
  daemonCrashes: w1.daemonCrashes + w2.daemonCrashes,
  totalSec,
  latency: { p50: pct(times, 0.5), p90: pct(times, 0.9), p95: pct(times, 0.95), p99: pct(times, 0.99), max: times[times.length - 1] || 0 },
  w1Rss: w1.rssSamples,
  w2Rss: w2.rssSamples,
  failures: failRows,
}, null, 2));
