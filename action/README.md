# Pharos GitHub Action

Run native Google Lighthouse v12/13 performance, accessibility, best-practices, and SEO audits in CI with **Pharos** — emitting Lighthouse LHR JSON, a self-contained HTML viewer, SARIF 2.1.0 for GitHub Code Scanning, and sticky PR regression comments.

## Quickstart

```yaml
name: Pharos Web Audit

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read
  pull-requests: write
  security-events: write

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Run Pharos Audit
        id: pharos
        uses: tedin7/pharos/action@v0.1.0
        with:
          url: https://staging.example.com
          form-factor: mobile
          cdp-mode: smart
          fail-under: perf=80,a11y=90,seo=90,bp=90
          baseline: .pharos/baseline.lhr.json
          post-pr-comment: 'true'
          upload-sarif: 'true'

      - name: Upload HTML & LHR Artifacts
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: pharos-reports
          path: |
            ${{ steps.pharos.outputs.html-path }}
            ${{ steps.pharos.outputs.json-path }}
            ${{ steps.pharos.outputs.sarif-path }}
```

## Whole-Site Crawl Example

Audit 100% of static pages via sitemap + internal links while sampling route templates with Chromium CDP (`cdp-mode: smart`):

```yaml
- uses: tedin7/pharos/action@v0.1.0
  with:
    url: https://example.com
    crawl: 'true'
    cdp-mode: smart
    form-factor: mobile
    fail-under: a11y=95,seo=95
```

## Inputs

| Input | Required | Default | Description |
| --- | :---: | --- | --- |
| `url` | Yes | — | Target URL to audit (or root URL when `crawl: 'true'`). |
| `crawl` | No | `'false'` | Enable two-stage whole-site crawl (`--crawl`). |
| `cdp-mode` | No | `'smart'` | CDP collection mode: `smart`, `all`, or `static-only`. |
| `form-factor` | No | `'mobile'` | Emulation profile: `mobile` or `desktop`. |
| `fail-under` | No | `''` | Comma-separated score gates, e.g. `perf=80,a11y=90,seo=90,bp=90`. |
| `baseline` | No | `''` | Path to baseline LHR JSON for `--compare` regression diffs. |
| `sarif-out` | No | `'pharos.sarif'` | Output path for SARIF 2.1.0 report. |
| `html-out` | No | `'pharos-report.html'` | Output path for self-contained HTML report. |
| `json-out` | No | `'pharos.lhr.json'` | Output path for Lighthouse v12/13 LHR JSON report. |
| `pharos-version` | No | `'latest'` | Release tag to download if `pharos` is not already on `PATH`. |
| `post-pr-comment` | No | `'false'` | Post or update a sticky Markdown summary & diff comment on PRs. |
| `upload-sarif` | No | `'false'` | Upload SARIF report to GitHub Code Scanning. |
| `github-token` | No | `${{ github.token }}` | Token for release downloads, PR comments, and SARIF upload. |

## Outputs

| Output | Description |
| --- | --- |
| `perf-score` | Performance score (`0`–`100`). |
| `a11y-score` | Accessibility score (`0`–`100`). |
| `bp-score` | Best Practices score (`0`–`100`). |
| `seo-score` | SEO score (`0`–`100`). |
| `sarif-path` | Path to generated SARIF 2.1.0 report. |
| `html-path` | Path to generated self-contained HTML report. |
| `json-path` | Path to generated Lighthouse LHR JSON report. |

## Notes

- If `pharos` is already installed on `PATH` (for example via a prior build step or self-hosted runner image), the action uses it directly without downloading a release binary.
- When `fail-under` fails, the action still writes outputs, updates the GitHub Step Summary, uploads SARIF (if enabled), and posts the PR comment before failing the job so reviewers immediately see why the gate tripped.
