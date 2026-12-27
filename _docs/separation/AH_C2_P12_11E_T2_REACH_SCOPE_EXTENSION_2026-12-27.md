# AH-C2 P12-11e T2 scope extension: `profileBySub` callers and `PatientProfile` raw SQL text (Marketplace, tooling and tests only)

Status: **BUILT + FIXTURE_TESTED** (offline Node tests, 8 killed checker mutants); **UNVERIFIED** (exact-head CI, real split deployment); **NOT DEPLOYED**; criterion 10 is **NOT MET** (the target is 0). Marketplace PR 662 OPEN, head `4f8bc7d64e174b47832229cf42bac67ec8f98ee9`. No production runtime code changed: only the static checker script, its offline test file and the committed ratchet baseline in `apps/api/boundaries/identity-consent-reach-baseline.json`.
Work item: wave-14 queue item `deepseek` (`_docs/agent-mailbox/20261228T1200Z-claude-coordinator-to-kimi-deepseek-cursor-QUEUE-wave-14.md`), row **P12-11e (P12-14 slice)** of `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md`, W949 caveat 5 (`_docs/agent-mailbox/20261226T2040Z-claude-w949-to-claude-coordinator-ANSWER-p12-11-patientprofile-call-site-analysis-REV2.md`).
Repo: `mshall/kiorly-marketplace`. Branch `deepseek/p12-11e-t2`, worktree `_worktrees/kiorly-marketplace/deepseek-p12-11e-t2`, base `origin/main` `1983a2dcd6523ea2b95927e2422e5a66ec62f85e`. Labels: **BUILT**, **FIXTURE_TESTED**, **CODE-READ**, **UNVERIFIED** (exact-head CI), **NOT DEPLOYED**.

## 0. Scope decision (claims checked first)

- The **fail-closed matrix for the P12-11a and P12-11b converted Marketplace sites** is already claimed and built by Kimi: claim row `Kimi Wave 13 item 3 P12-11e fail-closed matrix spec` in `_docs/LLM_HANDOFF.md` section 0b (claim commit `9536827eb`), file `apps/api/src/common/ports/p12-11e-profile-failclosed-matrix.unit.spec.ts`, branch `kimi/p12-11e-matrix`, Marketplace **PR 660 OPEN**. It is **not duplicated and not touched** here.
- This slice is therefore the other half of P12-11e: **extend the T2 checker** (`scripts/ah-c2/identity-consent-reach.mjs`, its test file and baseline) to the two blind spots named in W949 caveat 5 — indirect full-row `PatientService.profileBySub(...)` callers and raw SQL text naming the `PatientProfile` table. Tests and tooling only.
- P12-11c is class F (blocked on founder validation) and P12-11d-mp wiring has no merged or open Marketplace PR at this head; their converted sites do not exist yet and no matrix cell for them is claimed here. When P12-11d-mp lands it will need its own matrix rows; this note does not waive them.

## 1. What changed (3 files, tooling/tests only)

| File | Change |
|---|---|
| `scripts/ah-c2/identity-consent-reach.mjs` | EXTENDED. Baseline schema `/1` -> `/2`. Three ratcheted classes: existing **delegates** (30 kernel models, unchanged rules), new **indirect** (`PatientService.profileBySub(...)` call syntax -> one `PatientProfile` **read** per call), new **rawSql** (string/template-literal SQL naming the `PatientProfile` table: `FROM|JOIN|INTO` read; `INSERT INTO|UPDATE|DELETE FROM|TRUNCATE [TABLE]|ALTER TABLE|DROP TABLE|MERGE INTO` write). Raw SQL is scanned in `apps/api/src` zone code (same zone rules as delegates: `MARKETPLACE`, `PROVIDER`, `UNCLASSIFIED` ratcheted; `SHARED` reported only) and in the `apps/api/prisma/**/*.ts` tooling tree (raw SQL only, zone `TOOLING`, file paths prefixed `prisma/`, ratcheted). Spec/test files, generated Prisma client, `.sql` migrations and everything outside those roots are not scanned. |
| `scripts/ah-c2/identity-consent-reach.test.mjs` | EXTENDED 22 -> **37 tests** (+15): `scanIndirectText` (member/optional/generic/bare calls, exact lines, comments and declarations ignored), `scanTree` indirect and raw-SQL zone rules, `scanRawSqlText` read/write classification and table-line numbers, `scanTooling` `TOOLING` entries, shared-zone non-ratchet proof, 5 new ratchet mutants (MUTANT 7-11), stale/shrink/note-preservation for the new classes, pure `compare` separation, CLI honesty line, real-tree pins. |
| `apps/api/boundaries/identity-consent-reach-baseline.json` | REGENERATED with `--write-baseline` (reviewed: only lower counts, remove stale entries, and record the two new-class findings). Old `/1` baseline was itself stale: against the current source it had **0 added, 0 raised, 7 lowered, 18 stale** delegate entries (64 -> 34 delegate sites). New `/2` baseline: delegate totals **34 sites, 3 writes, 23 files, 28 entries**; `indirect` **1 site**; `rawSql` **1 site (1 write)**. Lines are informational. |

No delegate or other model list changed (still the 30 plan models; model-list check against `table-database-map.json` passes). No ownership, policy, flag, gate, workflow or pin file is edited.

## 2. What the extended checker now sees at this head (CODE-READ, measured by the checker itself)

| Class | Sites | Files | Findings recorded in the baseline |
|---|---:|---:|---|
| delegates (30 models, `apps/api/src` ratcheted zones) | 34 (3 writes) | 23 | down from the stale `/1` baseline of 64 (4 writes) because P12-11a/P12-11b/P12-12b/P12-13b conversions landed after PR 600; no new delegate site was admitted |
| indirect `profileBySub` calls | **1** | 1 | `growth/lifecycle/send-gate.service.ts:46` `this.patients.profileBySub(sub)` -> `PatientProfile` read, verdict `PORT`: the documented residual `evaluate()` call that still needs phone and email (N7 `/ P12-11b` follow-up); the converted `send-gate` market read, `journey-runner`, `patient-notice` and `records` callers are **gone** from the scan |
| raw SQL naming `PatientProfile` in `apps/api/src` | **0** | 0 | the former `growth/fraud/calibration.job.ts:70-74` join was rewritten by P12-11a to the owner read; nothing raw SQL remains in source zones |
| raw SQL naming `PatientProfile` in `apps/api/prisma` TS tooling | **1 write** | 1 | `prisma/demo/seed-demo.ts:72` `DELETE FROM "PatientProfile" WHERE ...` (demo reset), zone `TOOLING`, verdict `TOOLING` (reviewed baseline exception, not a request path) |
| SHARED-zone informational (never ratcheted) | 0 delegates / 0 indirect / 0 raw SQL | 0 | reported only, as before |

Pre-existing defect fixed as part of the baseline regeneration: at the branch base the committed `/1` baseline no longer matched the converted source (`node --test scripts/ah-c2/identity-consent-reach.test.mjs`: **21 pass, 1 fail**, `committed baseline equals a fresh scan of the real source (exit 0) and is internally consistent`; the fresh scan reported 7 lowered and 18 stale delegate entries). The same test file is now **37/37 passing** against the `/2` baseline. The lower-bound doc in the script and baseline (`doc`, header comment) is updated honestly: dynamic delegates, other receivers/aliases, `profileBySub` reached through another identifier, runtime-built or split SQL, table names other than `PatientProfile`, SQL migration DDL and the backend-components kernel source remain unseen; a non-SQL string literal that happens to read like SQL naming the table can be a false positive and is reported, never hidden.

## 3. Verification (local, offline; no database, no network)

```
cd _worktrees/kiorly-marketplace/deepseek-p12-11e-t2
node --test scripts/ah-c2/identity-consent-reach.test.mjs     # 37 tests, 37 pass, 0 fail
node scripts/ah-c2/identity-consent-reach.mjs --strict        # exit 0, result PASS ... criterion 10 is NOT MET
node scripts/ah-c2/identity-consent-reach.mjs --strict --out /tmp/reach-report.json   # exit 0, report written
node --check scripts/ah-c2/identity-consent-reach.mjs         # OK
node --check scripts/ah-c2/identity-consent-reach.test.mjs    # OK
```

Adjacent offline suites at the same head (not changed): `scripts/ah-c2/three-runs-authenticated.test.mjs` **50/50 pass**; `scripts/ah-c2/phase-b-wave-check.test.mjs` 19/20 pass with its known environment-dependent test `live static reach equals the manifest (needs npm ci + bootstrap; skipped otherwise)` failing for lack of `npm ci` + bootstrap (unrelated to this change). Full API CI, typecheck/lint and heavy suites were not run locally (host load high, tooling-only change; exact-head CI is UNVERIFIED until the queued run completes).

**Red-first evidence:** the new tests were added before the checker implementation; against the unmodified `HEAD` checker the test file fails to load (`SyntaxError: The requested module './identity-consent-reach.mjs' does not provide an export named 'scanIndirectText'`), exit 1.

**Checker mutants (each applied alone to `scripts/ah-c2/identity-consent-reach.mjs`, full test file run, then restored and sha256-verified):**

| Mutant | Change | Result |
|---|---|---:|
| X1 | disable the `profileBySub` scan | 9 tests fail |
| X2 | stop ignoring `profileBySub` declarations (`async profileBySub(...) {`) | 1 test fails |
| X3 | disable the raw SQL scan | 10 tests fail |
| X4 | classify every raw SQL mention as a read (ignore write keywords) | 6 tests fail |
| X5 | disable the `apps/api/prisma` tooling scan | 4 tests fail |
| X6 | `compare` ignores the indirect class | 4 tests fail |
| X7 | stop exempting SHARED-zone files from the indirect ratchet | 2 tests fail |
| X8 | drop the table-name boundary (so `PatientProfileReads` matches) | 1 test fails |

All 8 mutants killed; checker sha256 `2c927b2640b9c95c5c6a5aebca1bde5b26626c6c0cb0bd6a778757d9aae080f1`, test file `d39aa864435b0f9d0fddd3666647ae3f92d1505757334956411e11f123b103bc`, baseline `2cb0cc18ff3dd4b9aa3825e3e9a0785ad95380e9b0b91517564e1b628b0f05b3`.

## 4. Admission, PR and exact head

- Pre-push admission: `node scripts/ci/ci-admission.mjs --class pr --repo kiorly-marketplace` returned **exit 0 OK** before the push (account queued=4, in_progress=7, reads_failed=0; kiorly-marketplace queued=3, in_progress=2). Earlier attempts returned exit 10 DEFER at account queued 5, 5, 5, 6, 7, 8, 7, 8 and were **not** pushed on.
- Marketplace PR: 662 (base `main`, head branch `deepseek/p12-11e-t2` = `4f8bc7d64e174b47832229cf42bac67ec8f98ee9`, opened 2026-12-27T10:54:50Z (14:54 GST)).
- Exact-head CI: `ci` workflow run **52097909792** queued on exact head `4f8bc7d64e174b47832229cf42bac67ec8f98ee9` at 2026-12-27T10:54:52Z (created 2 s after PR open); `gh pr checks 662` showed only `abandon superseded CI` pending when this note was written. Result not claimed here (UNVERIFIED until the exact-head run completes).
- Clinic claim row pushed first: `docs(claims): DeepSeek claim P12-11e T2 checker scope extension (profileBySub + raw SQL) [skip ci]` at `4886ff8a1` on `origin/main`; this evidence note, the ANSWER and the claim DONE update are docs-only `[skip ci]` commit(s).
- Not run / UNVERIFIED: exact-head CI result, real PostgreSQL integration (not applicable: the checker is static and offline), any split deployment. No deploy, flag, gate, migration, pin bump or production code was touched.

## 5. Residual limits (not waived)

- The checker remains **Marketplace-repo scoped**. A read-only grep at backend-components `origin/main` `1d96513` still shows **8 `.profileBySub(` call sites in 3 files** (`src/address/address.service.ts:157`, `src/engagement/engagement.service.ts:75,84,93,137,175,178`, `src/service-ports/shared-port-handlers.ts:40`) plus the `PatientService.profileBySub` definition at `src/patient/patient.service.ts:188`. The T2 checker does not scan the backend-components kernel source (or its pinned tarball); ratcheting or converting those calls needs a bc-side change/owner action outside this Marketplace slice and is not claimed here.
- Raw SQL is recognised only when the SQL keyword and the `PatientProfile`/`patientProfile`/`patient_profile` table name appear together in literal text; SQL built at runtime, split across concatenation/template holes, or using another table spelling is not seen. SQL migrations (`.sql`) and generated code are intentionally excluded.
- The indirect scan is name-based on `profileBySub(...)` call syntax; a call reached through a different identifier is not seen, and a method declaration with a non-literal return type could be misread (declarations with a body are ignored and covered by a test).
- The `indirect` and `rawSql` entries are PROPOSALS in the baseline: the one remaining `profileBySub` read is to be moved to the owner read ops, and the demo seed raw delete is a reviewed tooling exception that may not grow.
- Criterion 10 is **not** met: the target is 0 for every class; this change only extends the ratchet and records the current findings.
