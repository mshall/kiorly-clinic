# REVIEW Marketplace PR 677 delta (criterion 7, shared CHECK judge as CLI)

review-head: 5cf5317c
review-verdict: APPROVE

Confirmed head `5cf5317c150a6e138625e563467afb4a025fd7c9` (gh pr view). Delta `024e8885..5cf5317c` touches only `apps/api/scripts/data-split-baseline.mjs` and `apps/api/scripts/data-split-check-constraints.mjs`. Review is STATIC (load 42 on 18 cores, far above 0.75 per core): tests UNVERIFIED by me.

Prior CHANGES_REQUESTED (OPAQUE_PINS / loader-site-pins.json entry): resolved. The judge is no longer imported (no dynamic `import()`), it is run via `spawnSync(process.execPath, [file, ...])`; `service-compose-guard.unit.spec.ts` and `loader-site-pins.json` are untouched (no diff vs origin/main), so no allowlist or pin grew.

Checks:
- Pin: `libs.lock.json` ref = 40-hex commit `aa422ca6...`, sha256 = full 64 hex `5494ccc7...edcfd8a`; `judgePin()` regex-validates both and throws if absent (fail closed). I fetched that commit independently: file sha256 matches the pin exactly.
- Fetch pinned to the commit (`git fetch --depth 1 <repo> <40-hex ref>`, then HEAD must equal ref), not a branch. Hash is verified in `ensureJudge()` before the path is returned and before any execution. Fetch failure, ref mismatch and hash mismatch all throw (execFileSync throws on non-zero).
- Injection: git, node and the judge all run with argument arrays (execFileSync/spawnSync, no shell). File name is a constant; golden path, rows temp file and `--today` are passed as separate argv entries; `--today` is validated by the judge (`YYYY-MM-DD`, exit 2 otherwise). Rows go through a mkdtemp temp dir, removed in `finally`.
- CLI contract at the pin matches the usage: `--golden`, `--rows`, `--today`, `--print-sql [--schema]`; exit 0 equal, 1 different, 2 unreadable (fail closed).
- Gate: scratch criterion 7 requires `status === 0` (null/signal/2 all fail); judge mutants require `status === 1` (stricter than before, an exit 2 does not count as a caught mutant). No guard weakened.
- Goldens unchanged by the delta: marketplace 214 CHECKs with exactly one NOT VALID `GrowthConfigVersion_approver_required_check`, expires 2027-03-31, with reason; platform 85, none NOT VALID. Counts equal listed entries.
- No `skip ci` token in the PR title or any of its 3 commit messages.

Non-blocking nits (no change required for merge):
1. `checksCmd` (the golden regeneration helper, not a CI gate) tests `r.status` truthiness; a null status (spawn failure/signal) would print "the judge accepts it". Prefer `r.status !== 0`.
2. `checkRows` uses `--print-sql` output with `client.query(sql)` (schema inlined by the judge with quote escaping); fine for the constant 'public'.

Labels: BUILT, STATIC_REVIEW; tests and CI run UNVERIFIED by this reviewer.
