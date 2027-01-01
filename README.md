# pharos

[![CI](https://github.com/tedin7/pharos/actions/workflows/ci.yml/badge.svg)](https://github.com/tedin7/pharos/actions/workflows/ci.yml)
[![BloodPkg](https://img.shields.io/badge/BloodPkg-pharos__core-c41e3a.svg)](https://bloodpkg.org/pkg/tedin7/pharos/pharos_core/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Blood](https://img.shields.io/badge/blood-0.0.28-e3142b.svg)](https://github.com/anomalyco/blood)
[![WASM](https://img.shields.io/badge/wasm-0%20imports%20%7C%20764%20KB-654ff0.svg)](wasm/README.md)

[Roadmap](docs/ROADMAP.md) · [Join with an agent](JOIN.md) · [Contributing](CONTRIBUTING.md) · [llms.txt](llms.txt)

A native, single-binary **Google Lighthouse v12/13 replacement** written in [Blood](https://github.com/anomalyco/blood).

`pharos` runs all 4 Lighthouse categories (**119 audits**: Performance with a pure-Blood port of Google Lighthouse `13.9.1`'s discrete-event **Lantern** simulator, Accessibility with `axe-core 4.14.1` parity, Best Practices, and SEO) over live Chromium via Chrome DevTools Protocol ([`tedin7/bloodwright`](https://github.com/tedin7/bloodwright)), with zero Node.js, zero `node_modules`, a zero-Chrome `--native` fast mode, a `0`-import WebAssembly core, and a built-in MCP stdio server.

> Independent open-source project — not affiliated with Google Lighthouse or the Blood project. Built with AI assistance.

---

## Benchmarks vs Google Lighthouse `13.9.1`

Measured on Linux `aarch64` (8 cores, 15 GiB RAM), Chromium `138.0.7204.168`, Node `v24.20.0`, invoking Google Lighthouse `13.9.1` directly (no `npx` startup overhead), with `VmRSS` sampled across the full process tree every 40 ms. Full methodology and per-site logs: [`bench/results/BENCHMARK.md`](bench/results/BENCHMARK.md).

### Speed & Memory

| Site | Lighthouse `13.9.1` | Pharos Cold (`--no-daemon`) | Pharos Warm (`daemon`) | Pharos `--native` (0-Chrome) | Runner RAM (LH → Pharos Cold) | Full Tree RAM (LH → Pharos Warm) |
|---|---:|---:|---:|---:|---:|---:|
| `example.com` | `16.32 s` | `2.63 s` (**6.2×**) | **`0.89 s`** (**18.3×**) | **`0.27 s`** (**61.3×**) | `416 MB` → **`8.1 MB`** (**51×**) | `1,681 MB` → **`731 MB`** (**2.3×**) |
| `rust-lang.org` | `12.03 s` | `3.60 s` (**3.3×**) | **`2.31 s`** (**5.2×**) | **`1.01 s`** (**11.9×**) | `424 MB` → **`11.2 MB`** (**38×**) | `1,722 MB` → **`738 MB`** (**2.3×**) |
| `en.wikipedia.org/wiki/Lighthouse` | `15.59 s` | `5.56 s` (**2.8×**) | **`3.13 s`** (**5.0×**) | **`2.23 s`** (**7.0×**) | `427 MB` → **`22.8 MB`** (**19×**) | `1,857 MB` → **`754 MB`** (**2.5×**) |
| `go.dev` | `17.18 s` | `6.36 s` (**2.7×**) | **`3.75 s`** (**4.6×**) | `8.63 s` (**2.0×**) | `463 MB` → **`23.8 MB`** (**19×**) | `1,834 MB` → **`758 MB`** (**2.4×**) |
| `tailwindcss.com` | `48.07 s` | `8.01 s` (**6.0×**) | **`6.34 s`** (**7.6×**) | **`2.37 s`** (**20.3×**) | `398 MB` → **`25.2 MB`** (**16×**) | `2,029 MB` → **`762 MB`** (**2.7×**) |
| **Total (5 sites)** | **`109.19 s`** | **`26.16 s`** (**4.2×**) | **`16.42 s`** (**6.7×**) | **`14.51 s`** (**7.5×**) | **16×–51× less runner RAM** | **2.3×–2.7× less total RAM** |

- **Binary footprint:** **`4.65 MB`** single binary vs **`212 MB`** (`95 MB` `node_modules` + `117 MB` `node` runtime) = **`45.6×` smaller**.
- **Warm CLI client peak RSS:** **`3.4–4.0 MB`** (`--native` peak RSS: **`5.8–9.5 MB`**).
- **WebAssembly core (`wasm/pharos_core.wasm`):** **`764.4 KB`**, **`0` host imports**, **`1.25 ms` warm** full static audit.

### Score Parity (Fresh 3-Run Medians vs Lighthouse `13.9.1`)

Across 10 primary public sites (`--runs 3` cold Chrome per run, 40 paired scores):

| Category | Mean \|Δ\| | Median \|Δ\| | Max \|Δ\| | Exact `0` Matches |
|---|---:|---:|---:|---:|
| **Performance** | **`2.50 pts`** | **`2`** | **`7`** | `2 / 10` *(LH own 3-run self-noise: mean `4.3`, max `14`)* |
| **Accessibility** | **`0.30 pts`** | **`0`** | **`3`** | **`9 / 10`** |
| **Best Practices** | **`0.40 pts`** | **`0`** | **`4`** | **`9 / 10`** |
| **SEO** | **`0.00 pts`** | **`0`** | **`0`** | **`10 / 10`** |
| **OVERALL (40 scores)** | **`0.80 pts`** | **`0`** | **`7`** | **`30 / 40` (75%)** |

On an extended 16-site suite (adding 6 unseen sites: `kernel.org`, `news.ycombinator.com`, `svelte.dev`, `astro.build`, `openstreetmap.org`, `developer.mozilla.org`, 64 paired scores): **`1.25 pts` overall mean |Δ|**, **`0.00 pts` median**, **`47 / 64` exact `0`**, **`SEO 16/16 = 0`**, **`A11y 14/16 = 0`**, **`BP 13/16 = 0`**, **`15/16` Perf within `0–7 pts`**.

---

## Why Pharos over Google Lighthouse

| Capability | Google Lighthouse `13.9.1` | Pharos `v0.1.0` |
|---|---|---|
| Runtime & install | Node.js + ~95 MB `node_modules` (`212 MB` total) | Single `4.65 MB` native binary (zero Node.js; still uses Chromium for live audits) |
| Total memory (incl. Chrome) | `1,681–2,029 MB` (Node + Chromium tree) | `731–762 MB` warm (`983–1,101 MB` cold) — **2.3×–2.7× less total RAM** (`~1.0–1.27 GB` saved) |
| Runner memory (CLI only) | `398–463 MB` Node RSS | `8–25 MB` cold (`3.4 MB` warm CLI, `6 MB` `--native` 0-Chrome) |
| Performance engine | JS Lantern (`@paulirish/trace_engine`) | Pure-Blood Lantern discrete-event DAG (`3,398 LOC`) |
| Persistent warm mode | None (cold boot every run) | Built-in `pharos daemon` (`0.89–6.34 s` full Chromium audit) |
| Multi-run median stability | External Lighthouse CI wrapper | Built-in `--runs N` (cold Chrome per run, median selection) |
| Whole-site crawling | Single URL only | Built-in `--crawl` (HTTP sweep + route-template clustering + CDP pool) |
| CI & AI integrations | JSON / HTML | LHR JSON, HTML, SARIF 2.1.0, Markdown, `--compare`, `--fail-under`, MCP stdio (`pharos mcp`) |
| Edge / browser embedding | Not embeddable | Zero-import `pharos_core.wasm` (`764 KB`, `1.25 ms` warm) |

---

## Quick Start

### Build from source

Requires Blood toolchain `0.0.25` (or newer) and Clang 16+. Chromium / Google Chrome is required only for live browser mode (`--native`, `analyze`, `audit-html`, and WASM require no browser).

```sh
git clone https://github.com/tedin7/pharos
cd pharos
blood pkg fetch
blood check --all-errors
blood test --release
blood build pharos_cli.main --release -o bin/pharos
```

### Run audits

```sh
# Single mobile audit (full Chromium CDP + Lantern simulation + 119 audits)
./bin/pharos https://example.com

# Desktop form factor + 3-run median stability + LHR JSON + HTML report
./bin/pharos https://example.com --desktop --runs 3 --json-out report.json --html-out report.html

# Persistent warm Chromium daemon (0.89s–6.3s per audit)
./bin/pharos daemon --port 9229 &
./bin/pharos https://example.com --port 9229
./bin/pharos daemon --port 9229 --stop

# Zero-Chrome fast static + subresource audit (~0.3–2.4s, ~6 MB RAM)
./bin/pharos https://example.com --native

# Whole-site crawl with route-template clustering
./bin/pharos crawl https://example.com --max-pages 50 --max-depth 3

# CI regression diff & score gate (exits 1 if below thresholds)
./bin/pharos https://example.com --compare baseline.json --fail-under perf=85,a11y=95,seo=95

# Offline Chrome DevTools trace analysis & local HTML auditing
./bin/pharos analyze trace.json --url https://example.com
./bin/pharos audit-html dist/index.html --url https://example.com

# Model Context Protocol (MCP) JSON-RPC 2.0 stdio server for AI agents
./bin/pharos mcp
```

### GitHub Action

```yaml
- uses: tedin7/pharos/action@v0.1.0
  with:
    url: https://example.com
    fail-under: perf=85,a11y=95,bp=90,seo=95
    sarif-out: pharos.sarif
```

### Zero-Import WebAssembly

```sh
./wasm/build.sh
```

See [`wasm/README.md`](wasm/README.md) and [`wasm/ABI.md`](wasm/ABI.md) for the JavaScript/TypeScript wrapper (`@pharos/wasm`).

---

## Architecture & Workspace Layout

```text
pharos/
├── workspace.blood              # Multi-package Blood workspace & capability grants
├── pkg/
│   ├── pharos_core/             # Pure caps: [] engine (119 audits, Lantern DAG, trace parser, LHR/HTML/SARIF/CLI)
│   ├── pharos_cdp/              # Live Chromium CDP collector (tedin7/bloodwright)
│   ├── pharos_crawl/            # Two-stage whole-site crawler, template clustering, --native HTTP mode
│   ├── pharos_cli/              # CLI, persistent warm daemon, MCP stdio server
│   └── pharos_wasm/             # Zero-import wasm32-unknown-unknown cdylib exports
├── wasm/                        # JS/TS wrapper, ABI docs, build script
├── action/                      # Composite GitHub Action
├── bench/                       # Differential parity & stress benchmark harnesses
└── docs/                        # ARCHITECTURE.md, PLAN.md, PROGRESS.md
```

### Capabilities & Security Model

- **`pharos_core` & `pharos_wasm`:** `caps: []` — strictly pure, deterministic, **zero `unsafe`**, **zero FFI**, zero filesystem/network/process access.
- **`pharos_cdp`:** `[.Clock, .Env, .Fs, .Process, .Scheduler, .Stdio]` via pinned [`tedin7/bloodwright`](https://github.com/tedin7/bloodwright) (`pharos-cdp-facade`).
- **`pharos_crawl` / `pharos_cli`:** minimal explicit `caps` and `grants` declared in `workspace.blood` (TLS roots, DNS, HTTP sockets, subprocess Chromium).

---

## Limitations

Be aware of what Pharos intentionally omits or does not yet match 1:1 with Google Lighthouse `13.9.1`:

- **No filmstrip screenshots / visual Speed Index:** Pharos omits `disabled-by-default-devtools.screenshot` to stay 4×–18× faster and avoid multi-megabyte JPEG trace bloat. Speed Index uses Lantern's layout-based Speed Index (`computeLayoutBasedSpeedIndex`) rather than visual filmstrip frame histograms, and HTML reports contain no screenshot strip.
- **Real Chromium is still required for live parity:** Default browser and `daemon` modes drive a real Chromium binary over CDP — Pharos replaces the Node.js runtime, `node_modules`, and JS Trace Engine, not the browser itself. `--native` mode and `pharos_core.wasm` run with zero Chrome, but perform static/HTTP-only checks (no client-side JS execution, no real paint/CLS/TBT measurements).
- **Variance on dynamic JS-heavy SPAs:** Across 10 public sites (`--runs 3` cold medians), mean |Δ| is `0.80 pts` (`2.50 pts` Performance, `max 7`), tighter than Lighthouse's own 3-run variance (`4.3` mean / `14` max). However, single runs (`--runs 1`) or pages with tasks straddling FCP (e.g. `svelte.dev`, where Lighthouse itself swung `18 pts` across 3 runs) can vary more — use `--runs 3` for CI regression gates.
- **Narrower diagnostic surface than full Lighthouse:** Pharos implements **119** scoring and core diagnostic audits (30 Performance, 51 Accessibility, 22 Best Practices, 16 SEO). It does **not** include Lighthouse's newer Insights panels, full JS source-map symbolication, third-party entity database (`third-party-web`), or CSS/JS coverage unless `--trace` is passed.
- **Native Accessibility engine (not `axe-core.js`):** Accessibility rules are implemented natively in Blood + DOM probe (modeled on `axe-core 4.14.1`, `0.30–0.44 pt` mean |Δ| across 16 sites, `14/16` exact `0`). Rare edge cases in deep Shadow DOM, cross-origin iframes, or complex dynamic ARIA widgets may differ from `axe-core.js`.
- **Pre-alpha toolchain & platform support:** Written in Blood `0.0.25` (pre-alpha compiler and stdlib TLS; no backwards-compatibility guarantee before 1.0). Verified on Linux `aarch64` and `x86_64`; macOS and Windows are not yet battle-tested.

---

## Docs

- [Benchmark & Parity Report](bench/results/BENCHMARK.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Audit Matrix & Plan](docs/PLAN.md)
- [Progress Log](docs/PROGRESS.md)

## License & Attributions

- **Pharos:** [MIT License](LICENSE).
- **Lantern simulator algorithms (`lantern_net.blood`, `lantern_graph.blood`, `lantern_sim.blood`, `lantern.blood`):** Ported in Blood from Google Lighthouse / Chromium Trace Engine (Apache-2.0).
- **Accessibility rule semantics:** Modeled after `axe-core 4.14.1` (MPL-2.0) / Google Lighthouse v13 audit definitions (Apache-2.0).
