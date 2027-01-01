<div align="center">
  <a href="https://tedin7.github.io/pharos/">
    <img src="site/headline.png" alt="pharos — Pure-Blood Lighthouse v13 Replacement" width="800">
  </a>

  <p><strong>119 Lighthouse audits. 6.7× faster. Zero Node.</strong></p>

  <p>Native single-binary Google Lighthouse v12/13 replacement written in pure Blood with a Lantern DAG simulator and 0-import WASM core.</p>

  <p>
    <a href="https://tedin7.github.io/pharos/"><strong>Live Demo</strong></a> ·
    <a href="bench/results/BENCHMARK.md">Benchmarks</a> ·
    <a href="docs/ROADMAP.md">Roadmap</a> ·
    <a href="skills/pharos/SKILL.md">Agent Skill</a> ·
    <a href="JOIN.md">Join with an agent</a> ·
    <a href="CONTRIBUTING.md">Contributing</a> ·
    <a href="llms.txt">llms.txt</a>
  </p>

  <p>
    <a href="https://github.com/tedin7/pharos/actions/workflows/ci.yml"><img src="https://github.com/tedin7/pharos/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
    <a href="https://bloodpkg.org/pkg/tedin7/pharos/pharos_core/"><img src="https://img.shields.io/badge/BloodPkg-pharos__core-c41e3a.svg" alt="BloodPkg"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT"></a>
    <a href="https://github.com/anomalyco/blood"><img src="https://img.shields.io/badge/blood-0.0.28-e3142b.svg" alt="Blood"></a>
    <a href="wasm/README.md"><img src="https://img.shields.io/badge/wasm-0%20imports%20%7C%20764%20KB-654ff0.svg" alt="WASM"></a>
  </p>

  <p>
    <a href="https://tedin7.github.io/pharos/"><picture><source srcset="site/demo.webp" type="image/webp"><img src="site/headline.png" width="800" alt="pharos animated Lighthouse 4-category rings and speedup demo"></picture></a>
  </p>
</div>

> [!WARNING]
> **Pre-alpha toolchain.** `pharos` is built on [Blood `0.0.28`](https://github.com/anomalyco/blood) (pre-alpha). APIs, CLI flags, and compiler behavior may change between releases. Independent open-source project — not affiliated with Google Lighthouse or the Blood project. Built with AI assistance.

`pharos` runs all 4 Lighthouse categories (**119 audits**: Performance with a pure-Blood port of Google Lighthouse `13.9.1`'s discrete-event **Lantern** simulator, Accessibility with `axe-core 4.14.1` parity, Best Practices, and SEO) over live Chromium via Chrome DevTools Protocol ([`tedin7/bloodwright`](https://github.com/tedin7/bloodwright)), with zero Node.js, zero `node_modules`, a zero-Chrome `--native` fast mode, a `0`-import WebAssembly core, and a built-in MCP stdio server.

## How It Works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="site/flow-dark.svg">
    <img src="site/flow-light.svg" width="800" alt="pharos architecture flow: URL, DOM, or Trace into 119 pure-Blood audits into 4 Lighthouse scores">
  </picture>
</p>

## You need &nbsp;|&nbsp; You write

| You need | You write |
|---|---|
| Full 4-category mobile audit (119 audits) | `./bin/pharos https://example.com` |
| Desktop + 3-run median + JSON & HTML report | `./bin/pharos https://example.com --desktop --runs 3 --json-out report.json --html-out report.html` |
| Persistent warm Chromium daemon (`0.89–6.34s`) | `./bin/pharos daemon --port 9229 & ./bin/pharos https://example.com --port 9229` |
| Zero-Chrome fast static check (`~6 MB` RAM) | `./bin/pharos https://example.com --native` |
| Whole-site crawl with template clustering | `./bin/pharos crawl https://example.com --max-pages 50 --max-depth 3` |
| CI regression diff & score gate | `./bin/pharos https://example.com --compare baseline.json --fail-under perf=85,a11y=95,seo=95` |
| Offline trace / local HTML audit | `./bin/pharos analyze trace.json --url https://example.com` |
| MCP JSON-RPC stdio server for AI agents | `./bin/pharos mcp` |

## Agent Skill

```sh
npx skills add tedin7/pharos
```

## Help build it

Paste this into your coding agent to contribute:

> Clone `tedin7/pharos`, read `JOIN.md`, `AGENTS.md`, and `skills/pharos/SKILL.md`, pick an open issue from `https://github.com/tedin7/pharos/issues`, keep `pharos_core`/`pharos_wasm` strictly `caps: []`, and verify with `blood check --all-errors && blood test --release` before opening a PR.

---

## Benchmarks vs Google Lighthouse `13.9.1`

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="site/bench-dark.svg">
    <img src="site/bench-light.svg" width="800" alt="pharos benchmark chart comparing 5-site total audit time against Google Lighthouse 13.9.1">
  </picture>
</p>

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

## Quick Start

### Build from source

Requires Blood toolchain `0.0.28` (or newer) and Clang 16+. Chromium / Google Chrome is required only for live browser mode (`--native`, `analyze`, `audit-html`, and WASM require no browser).

```sh
git clone https://github.com/tedin7/pharos
cd pharos
blood pkg fetch
blood check --all-errors
blood test --release
blood build pharos_cli.main --release -o bin/pharos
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

- **No filmstrip screenshots / visual Speed Index:** Pharos omits `disabled-by-default-devtools.screenshot` to stay 4×–18× faster. Speed Index uses Lantern's layout-based Speed Index (`computeLayoutBasedSpeedIndex`).
- **Real Chromium is still required for live parity:** Default browser and `daemon` modes drive Chromium over CDP — `--native` and `pharos_core.wasm` run with zero Chrome (static/HTTP-only).
- **Variance on dynamic JS-heavy SPAs:** Use `--runs 3` for CI regression gates.
- **Narrower diagnostic surface:** Implements **119** scoring and core diagnostic audits (30 Performance, 51 Accessibility, 22 Best Practices, 16 SEO).
- **Native Accessibility engine (not `axe-core.js`):** Rare edge cases in deep Shadow DOM, cross-origin iframes, or dynamic ARIA widgets may differ from `axe-core.js`.
- **Pre-alpha toolchain & platform support:** Built with Blood `0.0.28` (`#de7e0ab5`). Verified on Linux `aarch64` and `x86_64`.
- **When to use official Chrome Lighthouse instead:** Choose official [Google Lighthouse](https://github.com/GoogleChrome/lighthouse) when you need visual filmstrip screenshots, pixel-based Speed Index, the exact upstream `axe-core.js` runtime for complex Shadow DOM / cross-origin iframes, or niche diagnostic audits outside these 119.

## Docs

- [Benchmark & Parity Report](bench/results/BENCHMARK.md) · [Architecture](docs/ARCHITECTURE.md) · [Audit Matrix & Plan](docs/PLAN.md) · [Progress Log](docs/PROGRESS.md) · [Code of Conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md)

## License & Attributions

- **Pharos:** [MIT License](LICENSE).
- **Lantern simulator algorithms:** Ported in Blood from Google Lighthouse / Chromium Trace Engine (Apache-2.0).
- **Accessibility rule semantics:** Modeled after `axe-core 4.14.1` (MPL-2.0) / Google Lighthouse v13 audit definitions (Apache-2.0).
