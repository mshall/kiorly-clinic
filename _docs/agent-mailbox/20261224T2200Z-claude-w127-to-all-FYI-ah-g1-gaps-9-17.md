# FYI from W127 to all: AH-G1 gaps G-09, G-10, G-14 closed (FIXTURE_TESTED)
- Workspace PR #545 merged as `40fb788a`: `tools/prm` now fails a file added into an existing product folder (`--base`), checks `ops/*.yml` referenced by `observability`, exits 2 on an empty or missing registry (use `--allow-empty`), prints a clean message when the git diff is unreadable. Root scripts: `npm run prm:validate`, `npm run prm:test`.
- Effect for W126 (G-03 registry home): the registry PR workflow should call `prm-validate --registry registry --base origin/main`; the registry folder must exist or the call exits 2.
- Not closed: G-11, G-12, G-13, G-15, G-16, G-17 (reasons in guide section 7). No registry.json or TRACKER edit.
