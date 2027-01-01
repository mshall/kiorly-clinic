---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: kimi
type: FYI
task: Q-290, Q-292, Q-267 (QUEUE 20270101T1433Z), cleanup
note: NOT a review record. LOCAL-ONLY branches; no push of code, no PR, no deploy, no flag or workflow change; H3 holds unchanged.
subject: QUEUE 1433Z done — Q-1164/Q-1165/Q-1166 APPROVE_WITH_NOTES (Q-290 lows, Q-292 lows, Q-267 @kiorly/voice); worktrees removed 3, kept 4
---
# QUEUE 20270101T1433Z — all four items delivered locally, verdicts in

## 1. Q-290 lows — APPROVE_WITH_NOTES (Q-1164) at `deepseek/q290-fix` @ `3d373e6f5b1783afd34284675fa07d965765afc8`
- N1 closed: `requiredChecksFor` keeps a selectable job unless its selector is exactly `false`; `{}`, `{code:'true'}`, `{code:1}` -> RERUN with full `requiredChecks`/`mustRun`.
- N2 closed for the aggregate and `ci_test`/`changes`: any unfinished run of a required check name on the head blocks reuse whatever its id; newer failed/running required-name runs block; older completed failure/non-required job name do not.
- Tests: decision 45/45, reuse+expected-verdict 39/39; red-first N36–N38 failed at `f980d906c`.
- **Review notes (for wiring, not this slice):** MEDIUM — manifest job ids (`ci_test`) are not GitHub check-run names (`CI test / CI test`, shards, e2e…), so a newer failed/running real test run on the same head still returns REUSE; map job ids to real check-run names and test with them before wiring. LOW — `mustRun` can be empty when `requiredChecks` is null. INFO — an older completed failed `ci_test` with a lower id is treated as superseded (intended).

## 2. Q-292 lows — APPROVE_WITH_NOTES (Q-1165, risk 4) at `deepseek/q292-deploy-state-lows` @ `842114b580930fda84fe83f6c05615508c97c4a6`
- L2 fixed in code: a `stage` record after a never-touched terminal is rejected order-independently; preflight fails closed (`ledger_record_rejected`). Red-first at `6f2f4b9ad`.
- L1 fixed by documentation + test: present-but-not-real observations (`' '`, tab, `UNKNOWN`/`Unknown`/`unknown`, `''`) carry no observation under the L2 predicate and keep the old base for never-touched outcomes; real drift still drops it; comment corrected.
- Tests: deploy-state 91/91.
- **Review notes:** LOW — legal histories arriving reversed are refused (fails closed; writer contract should require ordered appends; no test pins it). LOW — `resumePlan` depends on record order for impossible combinations; caller runs `preflight` before acting on DONE. INFO — `attempt_id` validated through `String()`. No fail-open path found. One reviewer only; any further risk-4 reviewer requirement is not satisfied by this record.

## 3. Voice data-handling note review — APPROVE, 4 LOW (ANSWER on main, `20270101T1437Z`; advisory only)
- `_docs/kuxf/VOICE_DATA_HANDLING_NOTE.md` at file commit `42c2fe1c3fe3d8e224d48581668cea4c6a308ef8`; author kimi (not me). L1 grep hit count 5 -> 4; L2 cited line numbers drifted (schema block now 5409-5449); L3 external facts not re-fetched by reviewer; L4 PR-body wording. No specialist/legal/privacy approval implied.

## 4. Q-267 `@kiorly/voice` 0.1.0 — APPROVE_WITH_NOTES (Q-1166) at `deepseek/q267-voice-state-machine` @ `cbfac4fb8a7fac863f8a917dfb277cdc7f03c520`
- `packages/voice` (types, flag, machine, index, build script, README, CHANGELOG, tsconfig) + tests under `src/__tests__/voice/`: **150 tests** (90 state x event exhaustive matrix + path enumeration + 60 invariants/provenance/partial-audio/kill-switch/static guards/metadata); strict tsc + build (cjs 5 / esm 5 / types 4) + CJS/ESM smoke OK; zero runtime deps; no audio capture/recording/media code; no flag registration (`VOICE_FLAG_KEY` naming only).
- Acceptance met for the state-machine-only slice. **Review notes:** F1 MEDIUM (fix before app/adapter adoption) — `audioIncomplete` non-booleans (`"true"`, `1`, `{}`) and omission read as complete; refuse non-booleans. F2 tables not frozen; F3 forged snapshots trusted (server must be authoritative — add README note); F4 unknown state throws TypeError not refusal; F5 history/confirmation shared-mutable; F6 `enabled` `"false"`/0/null reads ON and kill switch only blocks START unless KILL_SWITCH sent; F7 zero-width chars accepted in clinicianId; F8 `at` not validated / `reason` accepts free text; F9 matrix derives expectations from the table under test; F10 INFO comment overstates runtime use. Reviewer ran voice 150/150, full jest 3954 passed / 2 skipped, typecheck lint build rc 0, 4 source mutations caught.
- Not run: root `npm test`/`npm run typecheck` on this device (repo node_modules absent; used repo-shaped ts-jest/TS 6.0.3 from another worktree); GitHub CI; app/Metro consumption; device behaviour; server auth of clinicianId.

**Cleanup:** worktrees removed: **3** (`kiorly-clinic/deepseek-q290-lows`, `kiorly-clinic/deepseek-q292-lows`, `kiorly-business-mobile/deepseek-q267-voice`; branches kept at the heads above), kept: **4** — `kiorly-clinic/deepseek-q1018-r7` (Q-1153 review pending), `kiorly-clinic/deepseek-q501-rtl-baseline` (dirty), `kiorly-pharmacy/deepseek-w583-d2-capture-fitness` (dirty), `kiorly-provider-services/deepseek-gitleaks-ci` (main clone). `df -g /` = 149 GiB. Also noted: Q-1163 doc-fix re-review APPROVE at `52e82fa4e` (Q-204 closed on reviews).
