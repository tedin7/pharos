# Pharos Architecture

> **Pharos** — Native Google Lighthouse v12/13 replacement written in Blood.
> Single ~2–3 MB native binary, zero Node.js, `caps: []` zero-import WebAssembly core, native CDP via `tedin7/bloodwright`, MCP server, HTML viewer, and SARIF output.

## 1. Design Principles

1. **Zero-capability pure core (`caps: []`):** All parsing, metric calculation, Lantern simulation, scoring, auditing, and report rendering live in `pkg/pharos_core` with `caps: []`, zero `unsafe`, and zero FFI. The exact same Blood code compiles to native CLI and zero-import WebAssembly (`pharos_core.wasm`).
2. **Explicit state machines & typed contracts:** Every audit result, score display mode, metric validity state, and crawl phase uses explicit enums — never loosely coupled booleans.
3. **Zero Node.js / zero heavy page injection:** Live browser metrics, Chrome traces, CSS/JS coverage, accessibility trees (`Accessibility.getFullAXTree`), and DOM snapshots (`DOMSnapshot.captureSnapshot`) are collected over native CDP through `tedin7/bloodwright`.
4. **Two-stage whole-site crawl pipeline:**
   - **Stage 1 (Static HTTP sweep, 0 Chrome):** High-throughput native HTTP crawl via `sitemap.xml` + internal links (~500–1,000 URLs/s) running all static SEO, security header, compression, render-blocking `<head>`, JSON-LD, broken-link, and static WCAG audits on 100% of pages while clustering URLs into route templates (`/blog/:slug`, `/product/:id`).
   - **Stage 2 (Smart CDP pool via `bloodwright`):** Reuses one Chromium process with parallel incognito `BrowserContext` tabs to collect real CWV + AXTree + Coverage on template representatives (`--cdp=smart`), every page (`--cdp=all`), or skipped entirely (`--static-only`).
5. **Lighthouse v12/13 parity (Δ ≤ 3 points):** Uses official log-normal scoring curves (p10/median control points), official category weights, simulated throttling (Lantern critical-path graph), and LHR JSON compatibility verified differentially against `npx lighthouse`.

## 2. Workspace Layout

```text
pharos/
├── workspace.blood
├── docs/
│   ├── ARCHITECTURE.md      # System design, capability boundaries, module contracts
│   ├── PLAN.md              # Complete ~100+ Lighthouse v12/13 audit matrix & milestones
│   └── PROGRESS.md          # Live parallel teamwork tracker & benchmark results
├── pkg/
│   ├── pharos_core/         # caps: [] — pure engine (native + WASM 0-import)
│   │   ├── package.blood
│   │   ├── types.blood      # Canonical PageSnapshot, TraceSummary, AuditResult, LhrReport
│   │   ├── scoring.blood    # Official Lighthouse v12/13 log-normal CDF & category weights
│   │   ├── trace.blood      # Streaming Chrome Trace JSON parser (FCP, LCP, CLS, TBT, SI, TTFB)
│   │   ├── lantern.blood    # Critical-path DAG & simulated mobile/desktop throttling
│   │   ├── html_scan.blood  # Fast zero-copy HTML/head/meta/aria/JSON-LD scanner
│   │   ├── audit_perf.blood # Performance audits (CWV + opportunities + diagnostics)
│   │   ├── audit_a11y.blood # Accessibility audits (AXTree + DOM + WCAG 2.2 contrast)
│   │   ├── audit_seo.blood  # SEO audits (crawlability, metadata, canonical, hreflang, structured data)
│   │   ├── audit_bp.blood   # Best Practices audits (HTTPS, CSP/HSTS/COOP, console, deprecations, images)
│   │   ├── engine.blood     # Orchestrates all 4 categories + regression diff (`compare`)
│   │   ├── report_lhr.blood # Lighthouse LHR v12/13 JSON encoder
│   │   ├── report_html.blood# Self-contained interactive HTML report viewer
│   │   ├── report_sarif.blood # SARIF 2.1.0 encoder for GitHub Code Scanning
│   │   ├── report_cli.blood # Compact terminal + Markdown + PR comment formatters
│   │   └── wasm_api.blood   # Zero-import WebAssembly entrypoints
│   ├── pharos_cdp/          # Live CDP collector built on tedin7/bloodwright
│   │   ├── package.blood
│   │   ├── collector.blood  # Emulation, tracing, network, coverage, AXTree, DOMSnapshot -> PageSnapshot
│   │   └── pool.blood       # Persistent Chromium + parallel incognito tab pool
│   ├── pharos_crawl/        # Stage 1 static HTTP crawler + sitemap/robots + route template clustering
│   │   ├── package.blood
│   │   ├── template.blood   # URL path tokenization & route template clustering
│   │   └── crawler.blood    # Concurrent static HTTP fetcher & link/sitemap extractor
│   └── pharos_cli/          # Single native binary + MCP stdio server + CI gate
│       ├── package.blood
│       ├── args.blood       # CLI argument parser (`audit`, `--crawl`, `analyze`, `mcp`, `--fail-under`)
│       ├── mcp.blood        # MCP stdio server (`pharos_audit`, `pharos_crawl`, `pharos_analyze_trace`)
│       └── main.blood       # Entrypoint
├── wasm/                    # npm wrapper + build script for zero-import pharos_core.wasm
├── action/                  # GitHub Action (`action.yml`) for PR diff comments & SARIF upload
└── bench/                   # Reproducible differential benchmark suite vs `npx lighthouse`
```

## 3. Shared Data Contract (`pharos_core.types`)

All I/O layers (`pharos_cdp`, `pharos_crawl`, WASM host, offline `trace.json` loader) normalize their inputs into a single pure value **`PageSnapshot`**:
- `url: str`, `final_url: str`, `status_code: u64`, `form_factor: FormFactor` (`.Mobile` | `.Desktop`)
- `headers: Vec<HeaderEntry>`, `html: str`
- `requests: Vec<NetworkRequest>` (timing, transfer size, decoded size, mime, status, protocol, render-blocking, cache headers)
- `trace_metrics: TraceMetrics` (nav start, TTFB, FCP, LCP, CLS, TBT, SI, INP, max potential FID, long tasks, main-thread breakdown, LCP element info)
- `dom: DomSummary` (node count, max depth, max children, title, meta tags, links, headings, images, forms, scripts, stylesheets, JSON-LD, inline styles, viewport, lang, doctype)
- `ax_nodes: Vec<AxNode>` (CDP Accessibility tree nodes for WCAG checks)
- `console_errors: Vec<ConsoleIssue>`, `coverage: CoverageSummary` (used/unused JS & CSS bytes)
- `robots_txt: Option<str>`, `has_valid_sourcemap: bool`, `is_https: bool`, `mixed_content_urls: Vec<str>`

From `PageSnapshot`, `pharos_core.engine.run_audit(snapshot, config)` is **100% deterministic, pure (`caps: []`), and reproducible** — returning `AuditReport` which encodes cleanly to LHR JSON, HTML, SARIF, Markdown, or terminal output.

## 4. `tedin7/bloodwright` CDP Integration Plan

`tedin7/bloodwright` already implements Chromium launch, CDP framing, `performance_trace.blood`, `coverage.blood`, `aria_snapshot.blood`, `emulation.blood`, `network.blood`, and `contexts.blood`.
Its internal CDP methods (`Page.call`, `Page.begin_performance_trace`, `Page.end_performance_trace`) are currently package-private (`fn`). We will expose a minimal public façade in `tedin7/bloodwright` (or local path during dev, pinned tag before release) for:
- Raw CDP command invocation (`cdp_call`) + event subscription
- Tracing start/stop returning the raw Chrome Trace JSON stream
- Incognito context creation/closing for the multi-tab pool
- Emulation (mobile/desktop viewport, user-agent, CPU slowdown, network throttling)
