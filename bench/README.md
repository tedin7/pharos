# Pharos Differential Benchmark Suite

Reproducible differential benchmark harness comparing **Pharos** against **`npx lighthouse`** on wall-clock latency, peak RSS memory (`/usr/bin/time -v` / `/proc`), and all 4 Lighthouse v12/13 category scores with an automated **Δ ≤ 3 points** parity gate.

## Files

- [`sites.json`](./sites.json) — 12 curated diverse public websites (static, docs, news, encyclopedia, SPAs, language portals, web apps).
- [`local_fixtures.mjs`](./local_fixtures.mjs) — Deterministic local HTTP fixture server serving 4 realistic pages (`/fast-clean`, `/slow-unoptimized`, `/broken-a11y`, `/broken-seo`) plus `/robots.txt` and `/sitemap.xml` for offline differential tests.
- [`run_bench.mjs`](./run_bench.mjs) — Zero-dependency benchmark runner writing `bench/results/latest.json` and `bench/results/BENCHMARK.md`.

## Quickstart

```bash
# Offline deterministic differential benchmark (4 local fixtures)
node bench/run_bench.mjs --local --pharos ./bin/pharos

# Public website benchmark (first 6 sites)
node bench/run_bench.mjs --sites 6 --pharos ./bin/pharos

# Full 12-site public suite (desktop profile)
node bench/run_bench.mjs --form-factor desktop --pharos ./bin/pharos

# Run standalone local fixture server for manual debugging
node bench/local_fixtures.mjs --port 4173
```
