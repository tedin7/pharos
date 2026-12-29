#!/usr/bin/env node
/**
 * Deterministic local HTTP fixture server for offline Pharos vs Lighthouse
 * differential benchmarking.
 *
 * Serves 4 realistic pages spanning the full audit spectrum:
 *   1. /fast-clean        — Clean, fast, accessible, SEO-ready baseline
 *   2. /slow-unoptimized  — Render-blocking assets, main-thread jank, CLS, large DOM
 *   3. /broken-a11y       — WCAG 2.1/2.2 contrast, ARIA, labels, heading & landmark defects
 *   4. /broken-seo        — Missing title/meta/viewport, noindex, bad links, malformed JSON-LD
 *
 * Also serves /robots.txt, /sitemap.xml, and deterministic CSS/JS/SVG assets.
 *
 * Usage:
 *   node bench/local_fixtures.mjs [--port 4173] [--host 127.0.0.1]
 */

import http from 'node:http';
import { pathToFileURL } from 'node:url';

const HERO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400" viewBox="0 0 800 400" role="img" aria-label="Pharos coastal lighthouse illustration">
  <rect width="800" height="400" fill="#0f172a"/>
  <circle cx="620" cy="100" r="48" fill="#fbbf24"/>
  <polygon points="360,360 440,360 422,120 378,120" fill="#f8fafc"/>
  <rect x="374" y="96" width="52" height="28" rx="4" fill="#ef4444"/>
  <polygon points="426,108 780,40 780,176" fill="#fde68a" fill-opacity="0.28"/>
  <rect y="350" width="800" height="50" fill="#1e3a8a"/>
</svg>`;

function buildFastCleanHtml(baseUrl) {
  const canonical = `${baseUrl}/fast-clean`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Pharos Fixture — Fast &amp; Clean Page</title>
  <meta name="description" content="Deterministic, fast, accessible, and SEO-compliant local benchmark page for Pharos differential testing.">
  <link rel="canonical" href="${canonical}">
  <meta property="og:title" content="Pharos Fixture — Fast &amp; Clean Page">
  <meta property="og:description" content="Deterministic fast and accessible benchmark fixture.">
  <meta property="og:type" content="website">
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "name": "Pharos Fixture — Fast & Clean Page",
    "url": "${canonical}",
    "description": "Deterministic fast and accessible benchmark fixture."
  }
  </script>
  <style>
    :root { color-scheme: light; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 16px;
      line-height: 1.6;
      color: #111827;
      background: #ffffff;
    }
    .skip-link {
      position: absolute;
      left: -9999px;
      top: 0;
      padding: 12px 16px;
      background: #111827;
      color: #ffffff;
    }
    .skip-link:focus { left: 16px; top: 16px; }
    header, main, footer { max-width: 820px; margin: 0 auto; padding: 20px 24px; }
    nav a {
      display: inline-block;
      min-width: 48px;
      min-height: 48px;
      line-height: 48px;
      margin-right: 16px;
      color: #1d4ed8;
      text-decoration: underline;
    }
    img { max-width: 100%; height: auto; display: block; border-radius: 8px; }
    .card { border: 1px solid #d1d5db; border-radius: 8px; padding: 16px; margin-top: 20px; }
  </style>
</head>
<body>
  <a class="skip-link" href="#main-content">Skip to main content</a>
  <header>
    <nav aria-label="Primary">
      <a href="${baseUrl}/fast-clean">Fast Clean</a>
      <a href="${baseUrl}/slow-unoptimized">Slow Fixture</a>
      <a href="${baseUrl}/broken-a11y">A11y Fixture</a>
      <a href="${baseUrl}/broken-seo">SEO Fixture</a>
    </nav>
  </header>
  <main id="main-content">
    <h1>Pharos Fast &amp; Clean Benchmark Page</h1>
    <p>This deterministic fixture is engineered to pass Core Web Vitals, WCAG 2.2 AA accessibility checks, SEO metadata audits, and best-practices rules.</p>
    <img src="${baseUrl}/assets/hero.svg" width="800" height="400" alt="Illustration of a coastal lighthouse shining a golden beam across dark blue water">
    <section class="card">
      <h2>Deterministic Audit Verification</h2>
      <p>Explicit dimensions eliminate layout shift, inline critical styles avoid render-blocking requests, and all interactive targets exceed 48x48 CSS pixels.</p>
    </section>
  </main>
  <footer>
    <p>Pharos deterministic local test suite.</p>
  </footer>
</body>
</html>`;
}

function buildSlowUnoptimizedHtml(baseUrl) {
  // Generate ~1,650 DOM nodes deterministically to trigger dom-size diagnostic.
  const rows = [];
  for (let i = 0; i < 400; i++) {
    rows.push(
      `<div class="grid-item" data-idx="${i}"><span class="tag">Item ${i}</span><span class="val">Metric value ${i * 7}</span><span class="sub">Category ${i % 12}</span></div>`
    );
  }
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Pharos Fixture — Slow &amp; Unoptimized Page</title>
  <meta name="description" content="Intentionally slow and unoptimized page with render-blocking CSS/JS, main-thread blocking, layout shift, and oversized DOM.">
  <link rel="stylesheet" href="${baseUrl}/assets/slow.css">
  <script src="${baseUrl}/assets/slow.js"></script>
</head>
<body>
  <main>
    <div id="late-banner-slot"></div>
    <h1>Slow &amp; Unoptimized Benchmark Fixture</h1>
    <p>Loads render-blocking unminified CSS and JS with synthetic latency, executes a deterministic main-thread long task, inserts an unreserved banner causing CLS, and renders an oversized DOM.</p>
    <img src="${baseUrl}/assets/hero.svg" alt="Unsized hero lighthouse illustration">
    <section id="large-dom">
      <h2>Oversized DOM Grid</h2>
      ${rows.join('\n      ')}
    </section>
  </main>
</body>
</html>`;
}

function buildBrokenA11yHtml(baseUrl) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
  <style>
    body { font-family: sans-serif; background: #ffffff; color: #222222; padding: 24px; }
    .low-contrast { color: #bdbdbd; background: #ffffff; font-size: 15px; }
    .low-contrast-btn { color: #c4c4c4; background: #eeeeee; border: 1px solid #dddddd; padding: 8px 12px; }
  </style>
</head>
<body>
  <div role="superwidget" id="dup-aria">
    <h1>Accessibility Failure Fixture</h1>
    <h4>Skipped heading level from h1 directly to h4</h4>
    <p class="low-contrast">This paragraph intentionally fails WCAG AA color contrast (ratio ~1.9:1 on white).</p>
    <img src="${baseUrl}/assets/hero.svg" width="400" height="200">
    <div>
      <button class="low-contrast-btn" tabindex="5"></button>
      <a href="${baseUrl}/fast-clean" tabindex="3"></a>
    </div>
    <form>
      <input type="text" id="dup-aria" placeholder="Unlabeled input">
      <input type="image" src="${baseUrl}/assets/hero.svg" width="40" height="20">
    </form>
    <div aria-hidden="true">
      <a href="${baseUrl}/fast-clean">Focusable link trapped inside aria-hidden container</a>
    </div>
    <ul>
      <div>Invalid non-li child inside unordered list</div>
    </ul>
  </div>
</body>
</html>`;
}

function buildBrokenSeoHtml(baseUrl) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="robots" content="noindex, nofollow">
  <link rel="canonical" href="relative/invalid-canonical">
  <script type="application/ld+json">
  { "@context": "https://schema.org", "@type": "Article", "headline": "Malformed JSON-LD"
  </script>
  <style>
    body { font-family: sans-serif; font-size: 9px; line-height: 1.2; padding: 12px; color: #111111; }
    .tiny-links a { display: inline-block; padding: 1px 2px; font-size: 9px; margin-right: 2px; }
  </style>
</head>
<body>
  <h1>SEO Failure Fixture</h1>
  <p>Missing title, missing meta description, missing viewport meta, blocked by noindex, invalid relative canonical, malformed JSON-LD, tiny font size, cramped tap targets, and non-descriptive links.</p>
  <img src="${baseUrl}/assets/hero.svg" width="400" height="200">
  <div class="tiny-links">
    <a href="${baseUrl}/fast-clean">click here</a>
    <a href="${baseUrl}/slow-unoptimized">more</a>
    <a href="${baseUrl}/broken-a11y">here</a>
    <a onclick="window.location='/fast-clean'">Uncrawlable JS anchor</a>
  </div>
</body>
</html>`;
}

function buildSlowCss() {
  const unusedBlocks = [];
  for (let i = 0; i < 650; i++) {
    unusedBlocks.push(
      `/* Unused verbose rule block ${i} for unminified & unused CSS diagnostics */\n` +
      `.unused-selector-component-${i} > .nested-wrapper-${i} {\n` +
      `    background-color: #f8fafc;\n` +
      `    border: 1px solid #cbd5e1;\n` +
      `    padding: 12px 16px 12px 16px;\n` +
      `    margin: 8px 0px 8px 0px;\n` +
      `    box-shadow: 0px 2px 4px rgba(15, 23, 42, 0.08);\n` +
      `}\n`
    );
  }
  return (
    `/* Unminified render-blocking stylesheet */\n` +
    `body { font-family: sans-serif; margin: 0; padding: 20px; color: #111827; background: #ffffff; }\n` +
    `.grid-item { display: flex; gap: 12px; padding: 4px 0; border-bottom: 1px solid #e5e7eb; }\n` +
    unusedBlocks.join('\n')
  );
}

function buildSlowJs() {
  const deadCode = [];
  for (let i = 0; i < 450; i++) {
    deadCode.push(
      `// Unused verbose helper function ${i} for unminified/unused JS diagnostics\n` +
      `function unusedFixtureHelper_${i}(inputValue, multiplierValue) {\n` +
      `    var intermediateResult = (inputValue || 1) * (multiplierValue || ${i + 1});\n` +
      `    return "computed-value-" + String(intermediateResult) + "-suffix-${i}";\n` +
      `}\n`
    );
  }
  return `/* Render-blocking unminified script with deterministic main-thread work + CLS */
(function runDeterministicSlowWork() {
  // Deterministic ~160ms synchronous main-thread long task to induce TBT.
  var start = performance.now();
  var acc = 0;
  while (performance.now() - start < 160) {
    acc = (acc + 1) % 9973;
  }
  window.__pharosSlowAcc = acc;

  // Deterministic post-load layout shift (~180px shift of main content).
  window.addEventListener('load', function () {
    setTimeout(function () {
      var slot = document.getElementById('late-banner-slot');
      if (slot) {
        var banner = document.createElement('div');
        banner.style.height = '180px';
        banner.style.background = '#fef3c7';
        banner.style.border = '2px solid #f59e0b';
        banner.style.padding = '16px';
        banner.textContent = 'Late-injected unreserved promotional banner (intentional CLS fixture).';
        slot.appendChild(banner);
      }
    }, 120);
  });
})();
${deadCode.join('\n')}`;
}

const SLOW_CSS = buildSlowCss();
const SLOW_JS = buildSlowJs();

/**
 * Starts the deterministic local fixture HTTP server.
 *
 * @param {{ host?: string, port?: number }} [options]
 * @returns {Promise<{ server: http.Server, baseUrl: string, sites: Array<Record<string, string>>, close: () => Promise<void> }>}
 */
export async function startFixtureServer(options = {}) {
  const host = options.host || '127.0.0.1';
  const port = options.port ?? 0;

  let baseUrl = '';

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', baseUrl || `http://${host}`);
    const pathname = reqUrl.pathname;

    if (pathname === '/' || pathname === '/fast-clean') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=31536000',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Content-Security-Policy': "default-src 'self'; style-src 'unsafe-inline' 'self'; script-src 'self'",
      });
      res.end(buildFastCleanHtml(baseUrl));
      return;
    }

    if (pathname === '/slow-unoptimized') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache',
      });
      res.end(buildSlowUnoptimizedHtml(baseUrl));
      return;
    }

    if (pathname === '/broken-a11y') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      });
      res.end(buildBrokenA11yHtml(baseUrl));
      return;
    }

    if (pathname === '/broken-seo') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      });
      res.end(buildBrokenSeoHtml(baseUrl));
      return;
    }

    if (pathname === '/assets/hero.svg') {
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
      res.end(HERO_SVG);
      return;
    }

    if (pathname === '/assets/slow.css') {
      setTimeout(() => {
        res.writeHead(200, {
          'Content-Type': 'text/css; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(SLOW_CSS);
      }, 120);
      return;
    }

    if (pathname === '/assets/slow.js') {
      setTimeout(() => {
        res.writeHead(200, {
          'Content-Type': 'application/javascript; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(SLOW_JS);
      }, 150);
      return;
    }

    if (pathname === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`);
      return;
    }

    if (pathname === '/sitemap.xml') {
      const urls = ['/fast-clean', '/slow-unoptimized', '/broken-a11y', '/broken-seo']
        .map((p) => `  <url><loc>${baseUrl}${p}</loc></url>`)
        .join('\n');
      res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
      res.end(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
      );
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found\n');
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve());
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : port;
  baseUrl = `http://${host}:${actualPort}`;

  const sites = [
    {
      id: 'local-fast-clean',
      name: 'Local: Fast & Clean',
      url: `${baseUrl}/fast-clean`,
      category: 'local-clean',
      formFactor: 'mobile',
      notes: 'Clean baseline expecting high Perf, A11y, BP, SEO.',
    },
    {
      id: 'local-slow-unoptimized',
      name: 'Local: Slow & Unoptimized',
      url: `${baseUrl}/slow-unoptimized`,
      category: 'local-perf-stress',
      formFactor: 'mobile',
      notes: 'Render-blocking CSS/JS, 160ms long task, CLS banner, 1600+ DOM nodes.',
    },
    {
      id: 'local-broken-a11y',
      name: 'Local: Broken A11y',
      url: `${baseUrl}/broken-a11y`,
      category: 'local-a11y-stress',
      formFactor: 'mobile',
      notes: 'Missing lang/title, contrast failure, invalid ARIA, unlabeled controls.',
    },
    {
      id: 'local-broken-seo',
      name: 'Local: Broken SEO',
      url: `${baseUrl}/broken-seo`,
      category: 'local-seo-stress',
      formFactor: 'mobile',
      notes: 'noindex, missing title/description/viewport, bad canonical & JSON-LD.',
    },
  ];

  const close = () =>
    new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });

  return { server, baseUrl, sites, close };
}

// Standalone CLI execution
const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  let port = 4173;
  let host = '127.0.0.1';
  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg === '--port' && process.argv[i + 1]) {
      port = Number(process.argv[++i]);
    } else if (arg === '--host' && process.argv[i + 1]) {
      host = process.argv[++i];
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node bench/local_fixtures.mjs [--port 4173] [--host 127.0.0.1]');
      process.exit(0);
    }
  }

  const { baseUrl, sites, close } = await startFixtureServer({ host, port });
  console.log(`Pharos local fixture server listening on ${baseUrl}`);
  for (const s of sites) {
    console.log(`  - ${s.id.padEnd(24)} ${s.url}`);
  }
  console.log(`  - ${'robots.txt'.padEnd(24)} ${baseUrl}/robots.txt`);
  console.log(`  - ${'sitemap.xml'.padEnd(24)} ${baseUrl}/sitemap.xml`);

  const shutdown = async () => {
    await close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
