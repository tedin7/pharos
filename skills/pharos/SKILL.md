---
name: pharos
description: Native single-binary Google Lighthouse v12/13 replacement written in Blood. Use when running web Performance, Accessibility, Best Practices, or SEO audits, Lantern simulations, whole-site crawls, zero-Chrome --native checks, CI --fail-under gates, MCP stdio tool calls, or embedding the 0-import pharos_core.wasm core.
---

# pharos

Pure-Blood, single-binary (`4.65 MB`) Google Lighthouse v12/13 replacement with 119 audits, discrete-event Lantern DAG simulation, `axe-core 4.14.1` accessibility parity, built-in MCP stdio server, and a `0`-import `764 KB` WebAssembly core.

## Install & Build

```sh
git clone https://github.com/tedin7/pharos
cd pharos
blood pkg fetch
blood check --all-errors
blood test --release
blood build pharos_cli.main --release -o bin/pharos
```

Use `blood map --sig` inside the workspace to inspect module signatures without reading full implementation files.

## Workspace & Capabilities

| Package | Caps | Purpose |
|---|---|---|
| `pkg/pharos_core` | `[]` | Pure 119-audit engine, Lantern DAG, trace parser, LHR/HTML/SARIF/Markdown |
| `pkg/pharos_wasm` | `[]` | Zero-import `wasm32-unknown-unknown` cdylib (`pharos_*` exports) |
| `pkg/pharos_cdp` | `[.Clock, .Env, .Fs, .Process, .Scheduler, .Stdio]` | Live Chromium CDP via `tedin7/bloodwright` (`pharos-cdp-facade`) |
| `pkg/pharos_crawl` | `[.Clock, .Fs, .Net, .Process, .Random, .Scheduler]` | Two-stage crawl, route-template clustering, `--native` HTTP mode |
| `pkg/pharos_cli` | CLI + daemon + MCP | Binary entry `pharos_cli.main` |

## Common Commands

```sh
# Full mobile audit (Chromium CDP + Lantern + 119 audits)
./bin/pharos https://example.com

# Desktop + 3-run median + LHR JSON + HTML report
./bin/pharos https://example.com --desktop --runs 3 --json-out report.json --html-out report.html

# Persistent warm Chromium daemon (0.89–6.34s per audit)
./bin/pharos daemon --port 9229 &
./bin/pharos https://example.com --port 9229
./bin/pharos daemon --port 9229 --stop

# Zero-Chrome static + subresource check
./bin/pharos https://example.com --native

# Whole-site crawl & CI gate
./bin/pharos crawl https://example.com --max-pages 50 --max-depth 3
./bin/pharos https://example.com --compare baseline.json --fail-under perf=85,a11y=95,seo=95

# Offline trace & local HTML
./bin/pharos analyze trace.json --url https://example.com
./bin/pharos audit-html dist/index.html --url https://example.com

# MCP stdio server
./bin/pharos mcp
```

## Key Guardrails

- Prefer `--runs 3` for CI regression gates on dynamic SPAs.
- Never add network/FS caps to `pharos_core` or `pharos_wasm`.
- Keep changes minimal and verify with `blood check --all-errors && blood test --release`.
