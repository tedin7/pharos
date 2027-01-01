# Changelog

## Unreleased

- Added GitHub Pages showcase (`index.html`, `.nojekyll`, `site/headline.png`, `site/share.png`, `site/demo.mp4`).
- Added Agent Skill (`skills/pharos/SKILL.md`), `AGENTS.md`, `SECURITY.md`, and `CHANGELOG.md`.

## v0.1.0

- Full 4-category Lighthouse v12/13 engine (119 audits: 30 Performance, 51 Accessibility, 22 Best Practices, 16 SEO) in pure-Blood `pharos_core` (`caps: []`).
- Pure-Blood Lantern discrete-event DAG simulator (`0.80 pts` overall mean |Δ| across 10 primary sites, `30/40` exact `0`).
- Live Chromium CDP collector (`pharos_cdp`), persistent warm `pharos daemon`, multi-run `--runs N` median stability, `--crawl`, `--native` 0-Chrome mode, `--compare`, `--fail-under`, SARIF 2.1.0, HTML/JSON/Markdown reports, MCP stdio server (`pharos mcp`), GitHub Action, and `0`-import `pharos_core.wasm` (`764 KB`).
