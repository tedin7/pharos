# pharos Roadmap

This roadmap separates what `pharos` already ships today from what is planned next toward `v1.0`.

## What `pharos` does today (`v0.1.0`)

- **Full 4-category Lighthouse v12/13 engine (`pkg/pharos_core`, `caps: []`, zero `unsafe`, zero FFI):** 119 audits (30 Performance, 51 Accessibility modeled on `axe-core 4.14.1`, 22 Best Practices, 16 SEO) with a pure-Blood discrete-event **Lantern** simulator.
- **Measured parity & speed (`bench/results/BENCHMARK.md`):** `0.80 pts` overall mean |Δ| across 10 primary sites (`--runs 3` cold medians, `30/40` exact `0`, SEO `10/10` exact `0`), `4.6×–18.3×` faster than Lighthouse `13.9.1`, `2.3×–2.7×` less total RAM (incl. Chrome), `4.65 MB` single binary.
- **Live Chromium CDP (`pkg/pharos_cdp`):** persistent daemon (`pharos daemon`) and cold multi-run median mode (`--runs N`) backed by `tedin7/bloodwright`.
- **Two-stage crawl & zero-Chrome mode (`pkg/pharos_crawl`):** HTTP sweep + `robots.txt` / `sitemap.xml` + route-template clustering + `--native` 0-Chrome mode.
- **Reports & CI (`pkg/pharos_core`, `pkg/pharos_cli`, `action/`):** LHR JSON, self-contained HTML viewer, SARIF 2.1.0, Markdown/CLI diff, `--compare`, `--fail-under`, composite GitHub Action (`action/action.yml`).
- **AI & Edge embedding:** built-in MCP stdio server (`pharos mcp`) and zero-import WebAssembly core (`wasm/pharos_core.wasm`, `764 KB`, `0` host imports).
- **Verified Blood `0.0.28` migration:** `blood check --all-errors` and `102/102` workspace tests pass on Blood `0.0.28`.

## How we're expanding it

### `v0.2.0` — Blood `0.0.28` Hygiene & Parity Polish
- Clean up Blood `0.0.28` `blood lint` warnings/advice (`empty_catch_swallow`, `silent_catch`, `large_copy_struct`, `unused_local`, `clone_in_loop`, `map_double_probe`, `manual_for_else`) so CI can enforce `blood lint` strictly.
- Sync stale toolchain version references (`0.0.25` -> `0.0.28`) in `wasm/build.sh` and docs, and add a dedicated `blood-0.0.28` GitHub Actions CI matrix check.
- Expand unit tests for edge-case HTML/CSS/ARIA constructs in `audit_a11y_tests.blood` and `html_scan_tests.blood`.
- Support optional third-party entity classification / lightweight domain grouping in `pharos_core` without bloating the binary or adding network calls.

### `v0.3.0` — Deeper Diagnostics & Cross-Platform Validation
- Optional filmstrip / screenshot capture flag (`--screenshots`) disabled by default so users can opt into visual debugging without slowing CI runs.
- Lighthouse v13 Insights parity (document latency, image delivery, render-blocking breakdown, font display diagnostics).
- Battle-test and verify CI builds on macOS (`arm64`) and Linux (`x86_64` + `aarch64`), plus Windows investigation.

### `v0.4.0` — Source Maps, Coverage & Crawler Enhancements
- Optional JS/CSS unused-coverage reporting when `--trace` is supplied, and lightweight source-map validation checks.
- Better Shadow DOM and cross-origin iframe coverage for Accessibility audits in `pharos_cdp`.
- Configurable crawl concurrency, rate limits, and custom headers in `pharos_crawl`.

### `v1.0.0` — Stable Native Lighthouse Replacement
- Frozen LHR JSON, CLI flag, MCP tool, and WASM ABI contracts aligned with Blood `1.0`.
- Reproducible release binaries for Linux `x86_64`/`aarch64` and macOS `arm64`, plus published `@pharos/wasm` package.

Want to help? Pick an issue and follow [`JOIN.md`](../JOIN.md).
