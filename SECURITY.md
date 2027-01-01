# Security Policy

## Reporting a Vulnerability

Please report security issues privately via GitHub Security Advisories (`https://github.com/tedin7/pharos/security/advisories/new`) rather than opening a public issue.

Include a minimal reproduction (command, flags, or sanitized HTML/trace fixture) and the `pharos` / Blood toolchain version.

## Capability & Trust Boundaries

- **`pkg/pharos_core` & `pkg/pharos_wasm`:** `caps: []` — pure computation, zero `unsafe`, zero FFI, zero filesystem, network, or process access.
- **`pkg/pharos_cdp`:** launches/connects to Chromium via `tedin7/bloodwright` (`[.Clock, .Env, .Fs, .Process, .Scheduler, .Stdio]`).
- **`pkg/pharos_crawl` & `pkg/pharos_cli`:** perform outbound HTTP(S) fetches and local report writes when explicitly invoked.

Treat untrusted HTML, traces, and remote URLs carefully when deploying `pharos` in CI or multi-tenant environments.
