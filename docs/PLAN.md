# Pharos Master Plan & Lighthouse v12/13 Audit Catalog

## Goal
Build **Pharos** (`tedin7/pharos`, MIT) — a full-scope native replacement for Google Lighthouse v12/13 written in Blood:
- **All 4 categories (~100+ audits):** Performance, Accessibility, Best Practices, SEO
- **Score parity target:** Δ ≤ 3 points vs `npx lighthouse` across 10–20 public real-world websites
- **Targets:** Single CLI binary, `pharos_core.wasm` zero-import, `pharos mcp` server, self-contained HTML viewer, SARIF 2.1.0 + GitHub Action, reproducible benchmark suite (`bench/`).

---

## Lighthouse v12/13 Audit Matrix (104 Audits Target)

### A. Performance (30 audits — Official v12/13 Weights: FCP 10%, SI 10%, LCP 25%, TBT 30%, CLS 25%)
- **Core Metrics (6):** `first-contentful-paint`, `largest-contentful-paint`, `total-blocking-time`, `cumulative-layout-shift`, `speed-index`, `server-response-time` (TTFB)
- **Diagnostic Metrics (4):** `interactive` (TTI), `max-potential-fid`, `first-meaningful-paint`, `mainthread-work-breakdown`
- **Opportunities (12):** `render-blocking-resources`, `unused-css-rules`, `unused-javascript`, `modern-image-formats`, `uses-optimized-images`, `uses-responsive-images`, `offscreen-images`, `uses-text-compression`, `unminified-css`, `unminified-javascript`, `redirects`, `uses-rel-preconnect`
- **Diagnostics (8):** `dom-size`, `bootup-time`, `total-byte-weight`, `uses-long-cache-ttl`, `third-party-summary`, `largest-contentful-paint-element`, `layout-shifts`, `font-display`

### B. Accessibility (36 audits — WCAG 2.1/2.2 A + AA)
- **Names & Labels (10):** `image-alt`, `input-image-alt`, `button-name`, `link-name`, `label`, `document-title`, `frame-title`, `object-alt`, `svg-img-alt`, `aria-input-field-name`
- **ARIA Correctness (10):** `aria-allowed-attr`, `aria-hidden-body`, `aria-hidden-focus`, `aria-required-attr`, `aria-required-children`, `aria-required-parent`, `aria-roles`, `aria-valid-attr`, `aria-valid-attr-value`, `aria-deprecated-role`
- **Document & Navigation (8):** `html-has-lang`, `html-lang-valid`, `html-xml-lang-mismatch`, `bypass`, `heading-order`, `landmark-one-main`, `tabindex`, `meta-viewport`
- **Color, Tables, Lists & Media (8):** `color-contrast`, `duplicate-id-aria`, `list`, `listitem`, `definition-list`, `dlitem`, `td-headers-attr`, `meta-refresh`

### C. Best Practices (22 audits)
- **Trust & Security (9):** `is-on-https`, `redirects-http`, `csp-xss`, `hsts`, `coop`, `xfo-or-frame-ancestors`, `trusted-types`, `no-vulnerable-libraries`, `geolocation-on-start`
- **Browser Health & Errors (7):** `errors-in-console`, `inspector-issues`, `deprecations`, `doctype`, `charset`, `valid-source-maps`, `paste-preventing-inputs`
- **Media & UX (6):** `unsized-images`, `image-aspect-ratio`, `image-size-responsive`, `notification-on-start`, `third-party-cookies`, `js-libraries`

### D. SEO (16 audits)
- **Crawling & Indexing (8):** `is-crawlable`, `robots-txt`, `http-status-code`, `canonical`, `hreflang`, `crawlable-anchors`, `link-text`, `sitemap-valid`
- **Content & Metadata (8):** `document-title`, `meta-description`, `viewport`, `font-size`, `tap-targets`, `image-alt`, `structured-data-jsonld`, `open-graph-meta`

**Total:** **104 audits** across all 4 categories + Lantern critical-path simulator + regression diff engine.

---

## Phased Parallel Execution Plan

### Wave 1 — Foundation & Pure Core (`pharos_core`, `caps: []`)
- **Coordinator:** Create workspace skeleton, `types.blood`, verify `blood check --all-errors` green.
- **Worker 1 (Perf & Scoring):** `scoring.blood` (log-normal CDF, erf, p10/median curves), `trace.blood` (Chrome Trace JSON parser), `lantern.blood` (critical-path DAG simulator), `audit_perf.blood` (30 audits) + unit tests.
- **Worker 2 (HTML, A11y, SEO, BP):** `html_scan.blood` (fast HTML/meta/ARIA/JSON-LD scanner), `audit_a11y.blood` (36 audits + WCAG contrast math), `audit_seo.blood` (16 audits), `audit_bp.blood` (22 audits) + unit tests.
- **Worker 3 (Reports & Diff):** `engine.blood` (4-category runner + regression diff), `report_lhr.blood` (LHR v12/13 JSON), `report_html.blood` (self-contained HTML viewer), `report_sarif.blood` (SARIF 2.1.0), `report_cli.blood` (terminal + Markdown + PR comment) + unit tests.

### Wave 2 — Live CDP (`bloodwright`), Static Crawler, CLI & MCP
- **Worker 4 (`pharos_cdp`):** Expose minimal public CDP façade on `tedin7/bloodwright` + implement `pharos_cdp` (`collector.blood`, `pool.blood`) mapping CDP Tracing/Network/Coverage/AXTree/DOMSnapshot -> `PageSnapshot`.
- **Worker 5 (`pharos_crawl`):** Implement Stage 1 HTTP crawler (`crawler.blood`), `robots.txt` & `sitemap.xml` parser, and route template clustering (`template.blood`).
- **Worker 6 (`pharos_cli` + MCP):** Implement full CLI (`args.blood`, `main.blood`: single URL, `--crawl`, `analyze`, `--fail-under`, `--compare`) + `mcp.blood` (`pharos mcp` stdio server).

### Wave 3 — WASM, GitHub Action, Differential Benchmarks & Release Gate
- **Worker 7 (WASM + Action):** `wasm_api.blood` zero-import WASM build + `wasm/` npm wrapper + `action/action.yml` GitHub Action.
- **Worker 8 (Benchmarks & Calibration):** Differential test harness (`bench/`) comparing `pharos` vs `npx lighthouse` across 10–20 real public sites, calibrating scoring curves & Lantern params to Δ ≤ 3 points, measuring wall time, CPU, and RSS RAM.
- **Final Release Gate:** `BLOOD_JOBS=4 blood check`, `blood test --release`, `blood lint`, `blood build --release`, `blood-kit public-check`.
