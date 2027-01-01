# AGENTS.md

This is a multi-package Blood workspace (`workspace.blood` + `pkg/*`).

- Run `blood guide` for Blood syntax and laws, `blood guide std` for typed stdlib signatures, and `blood guide list` for all topics.
- Run `blood map --sig` to inspect exported signatures before opening large `.blood` files.
- Keep `pkg/pharos_core` and `pkg/pharos_wasm` strictly pure (`caps: []`, zero `unsafe`, zero FFI).
- Verify changes with `blood check --all-errors`, `blood lint`, and `blood test --release`.
- See `skills/pharos/SKILL.md`, `CONTRIBUTING.md`, and `JOIN.md` for workflow conventions.
