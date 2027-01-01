# Contributing to pharos

Thanks for contributing to `pharos`!

## Core Design Constraints

- **`pkg/pharos_core` and `pkg/pharos_wasm` must stay `caps: []`, zero `unsafe`, zero FFI, and 0 WASM host imports.**
- **Explicit state machines & typed contracts** over coupled booleans.
- **No Node.js dependencies** in the native CLI or WASM core.
- **Preserve Lighthouse `13.9.1` parity** — changes to scoring curves, Lantern, or audit semantics should explain expected parity impact and include tests.

## Toolchain Setup

Install **Blood `0.0.28`** and run:

```sh
blood --version
blood pkg fetch
blood check --all-errors
blood lint
BLOOD_NO_VERDICT_CACHE=1 blood test
```

Note: Blood `0.0.28` introduced stricter `blood lint` checks; existing pre-0.0.28 warnings are tracked in open issues and must not be added to in new PRs.

## Workspace Layout

| Package | Role |
|---|---|
| `pkg/pharos_core` | Pure `caps: []` audit engine (119 audits), Lantern simulator, trace parser, LHR/HTML/SARIF/CLI encoders |
| `pkg/pharos_wasm` | Zero-import `wasm32-unknown-unknown` exports matching `wasm/ABI.md` |
| `pkg/pharos_cdp` | Live Chromium CDP collector (`tedin7/bloodwright`) |
| `pkg/pharos_crawl` | Stage-1 HTTP crawler, `robots.txt`/`sitemap.xml`, template clustering, `--native` mode |
| `pkg/pharos_cli` | CLI binary, persistent warm `daemon`, MCP stdio server |
| `wasm/` | JS/TS wrapper, ABI docs, `build.sh` |
| `action/` | Composite GitHub Action (`action.yml`) |
| `bench/` | Differential parity & stress benchmarks vs Lighthouse `13.9.1` |

## Pull Request Guidelines

1. Keep PRs focused and atomic (one audit, bugfix, lint cleanup, or feature per PR).
2. Add unit tests in the matching `*_tests.blood` file.
3. Verify `blood check && BLOOD_NO_VERDICT_CACHE=1 blood test` exits `0` and add zero new `blood lint` findings.
