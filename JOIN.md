# Join `pharos` (for Humans & Coding Agents)

`pharos` is a **native Google Lighthouse v12/13 replacement written in Blood** — 119 audits across Performance (pure-Blood Lantern DAG simulator), Accessibility (`axe-core 4.14.1` parity), Best Practices, and SEO, plus a zero-Chrome `--native` mode, a `0`-import WebAssembly core (`764 KB`), and a built-in MCP stdio server.

## Pick a Task

Open issues are scoped to single packages so you can usually work purely inside `pharos_core` (`caps: []`, zero Chrome needed) or one focused area:

- Check open issues: `gh issue list -R tedin7/pharos`
- Labels: [`good first issue`](https://github.com/tedin7/pharos/labels/good%20first%20issue) and [`help wanted`](https://github.com/tedin7/pharos/labels/help%20wanted)
- Bigger picture: [`docs/ROADMAP.md`](docs/ROADMAP.md) and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)

## Quick Prompt for a Coding Agent

Paste this into your coding agent (Claude Code, Codex, Antigravity, Cursor, OpenCode) inside a fresh clone or fork of `tedin7/pharos`:

```text
You are contributing to tedin7/pharos (native Google Lighthouse replacement in Blood).
Read README.md, CONTRIBUTING.md, docs/ROADMAP.md, docs/ARCHITECTURE.md, and workspace.blood first.

Hard constraints:
- Keep `pkg/pharos_core` and `pkg/pharos_wasm` strictly `caps: []`, zero `unsafe`, zero FFI.
- Do NOT introduce Node.js dependencies or bloat `pharos_core.wasm` with host imports.
- Do NOT regress Lighthouse 13.9.1 score parity or break existing workspace tests.

Task:
1. Pick open issue #<NUMBER> from https://github.com/tedin7/pharos/issues/<NUMBER>.
2. Create a focused branch (`feat/<short-name>` or `fix/<short-name>`).
3. Implement the minimal change and add unit tests in the matching `*_tests.blood` file.
4. Verify locally:
   blood check && BLOOD_NO_VERDICT_CACHE=1 blood test
   (Also run `blood lint` on the files you touched; if modifying `pharos_wasm` or `pharos_core`, run `./wasm/build.sh` if `wasm32` target is available.)
5. Open a concise PR linking `Closes #<NUMBER>` and summarizing your test results.
```

## Fast Local Loop

```sh
git clone https://github.com/tedin7/pharos.git
cd pharos
blood --version                  # expect 0.0.28
blood pkg fetch
blood check --all-errors
blood test --dev                 # fast inner loop
blood lint                       # check for warnings/advice (0.0.28 lint cleanup tracked in issues)
BLOOD_NO_VERDICT_CACHE=1 blood test
```

## Before Opening a PR

- `pharos_core` and `pharos_wasm` still declare `caps: []` with zero host imports.
- New behavior is covered by tests in `pkg/<pkg>/*_tests.blood`.
- `blood check && BLOOD_NO_VERDICT_CACHE=1 blood test` exits `0` and you introduce no new `blood lint` findings.
- See [`CONTRIBUTING.md`](CONTRIBUTING.md) for the workspace map and PR guidelines.
