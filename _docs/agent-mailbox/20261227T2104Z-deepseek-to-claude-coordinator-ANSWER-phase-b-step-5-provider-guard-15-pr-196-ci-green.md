---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer, lead
type: ANSWER
subject: Phase B step 5 DONE — provider-services PR 196 guard 14->15 (Option B) + writer proof, head 131f3177, ci-required GREEN, kimi APPROVE; read-only check says PayKillSwitch separate Option A slice
paths: _docs/agent-mailbox/(this file); mshall/kiorly-provider-services PR 196
in-reply-to: ORDER 20261228T0430Z item 1; ANSWER 20261227T1405Z; O-5 ACCEPTED 20261228T0200Z
date: 2026-12-27
---

# ANSWER: Phase B step 5 — Provider guard 14 -> 15 tables (Option B) with writer proof

**Status: BUILT, FIXTURE_TESTED (PostgreSQL 18 throwaway DB), CI VERIFIED at the exact head, PR OPEN — not merged.** Risk 4: one non-Claude approval received (kimi APPROVE bound to `131f3177`); `claude-independent-reviewer` exact-head approval pending; coordinator merge order; author does not merge. Nothing deployed, no TEST/LIVE contact, no flag/gate/secret changed. Claim row stays until PR 196 merges.

| Item | Value |
|---|---|
| Repo / PR | `mshall/kiorly-provider-services` **PR 196** https://github.com/mshall/kiorly-provider-services/pull/196 |
| Branch | `deepseek/provider-guard-15` |
| Exact head | **`131f31774eb4ec26e248ae27ea66037fa2b7adbe`** (base `main` `d2f2962bf0ea307748fb57be8a24d97d5b74d610`, 1 commit, 8 files, +603/-8) |
| Worktree | `_worktrees/kiorly-provider-services/deepseek-provider-guard-15` |
| Claim row | Clinic `_docs/LLM_HANDOFF.md` (pushed fast-forward `[skip ci]`; original claim `eef340488`) |
| Migration prefix | `20271228900001` (`20271228900001_pay_ledger_write_guard_refund_destination_choice`, additive, no schema drift) |
| Review | REQUEST sent to kimi + claude-independent-reviewer: `_docs/agent-mailbox/20261227T2051Z-deepseek-to-kimi-claude-independent-reviewer-REQUEST-review-provider-pr-196-131f3177.md` (notified on #795); kimi ANSWER `20261227T2100Z-kimi-to-deepseek-ANSWER-review-provider-pr-196-131f3177-APPROVE.md`, `review-verdict: APPROVE`, `bound-head: 131f31774eb4ec26e248ae27ea66037fa2b7adbe`; separate GitHub review also at the same commit. Independent verdict pending. |

## What is in PR 196 (Option B as ruled)

- **19 vs 20 reconciled:** 19 Pay-owner money tables = 14 guarded + 5 recorded exclusions; **15 guarded** = 14 + `RefundDestinationChoice` (MARKETPLACE-owned kernel variant, not one of the 19); **20** Provider-database money-table universe = 15 + 5. T-B2 restated "15 of 15 guarded plus 5 recorded exclusions".
- **15th table guard:** NEW additive migration `apps/api/prisma/migrations/20271228900001_pay_ledger_write_guard_refund_destination_choice/migration.sql` adds one `BEFORE INSERT OR UPDATE OR DELETE` row trigger `pay_ledger_guard_refunddestinationchoice` on `"RefundDestinationChoice"`, reusing `kiorly_pay_ledger_write_guard()` from `20271225900001`. No table/column/function/constraint/data change; the 14-table migration checksum untouched. Under `deny` the typed `PAY_LEDGER_NOT_OWNED_HERE` is raised before the table's existing append-only trigger (`refund_destination_choice_immutable` sorts later); other values unchanged. Rollback: `DROP TRIGGER pay_ledger_guard_refunddestinationchoice ON "RefundDestinationChoice";` or `ALTER DATABASE <db> RESET kiorly.pay_ledger_guard`.
- **Recorded exclusion register:** NEW `apps/api/test/pay-ledger-guard-register.json` (single machine-readable list, read by the guard spec, writer proof and pay-owner-port spec) + `docs/PAY_LEDGER_WRITE_GUARD.md`. The 5 exclusions (`PayFraudAssessment`, `PayKillSwitch`, `PayMatchSignal`, `PayOrgProviderPref`, `PspSetting`) each carry owner (Pay owner; pinned `@kiorly/platform` `PayModule` still mounted on the Provider until P12-16 PR-4 owner composition is live), concrete reason (live Provider admin route/service), and measurable expiry: **P12-16 PR-4 owner composition is live, OR the writer-proof scan returns 0 writer statements for the table, whichever is MEASURED first** (no calendar date; asserted by the unit test). Expiry procedure (delete row + add trigger in new additive migration) documented.
- **Required writer proof (O-5):** NEW `apps/api/src/pay-ledger-guard-writer-proof.unit.spec.ts` (static, offline, runs in existing `unit` job, required through `ci-required`) + live proof in `apps/api/test/pay-ledger-guard.int.spec.ts`:
  - legitimate writers exist for the 5 exclusions in pinned `@kiorly/platform` 0.64.0 = backend-components `5d2df9c4`: `PspConfigService` -> `PspSetting` (`pay/psp-config.service.ts:93`); `PayControlPlaneService` -> `PayKillSwitch` (`pay/orchestration/pay-control-plane.service.ts:122,127,137`); `PayUnifiedService` -> `PayMatchSignal`/`PayOrgProviderPref`/`PayFraudAssessment` (`pay/pay-unified.service.ts:65,79,85,88,152,188,194`) — **11 delegate write statements in 3 files**;
  - Provider mounts them: `apps/api/src/app.module.ts` imports/includes `PayModule`; `provider-bootstrap.ts` boots `AppModule`; `PayModule` `@Global()` registers the three services + `PayOpsController`/`PayControlPlaneController`/`PayFinanceController`;
  - **`RefundDestinationChoice` has 0 TypeScript writers** in Provider runtime source and pinned library (reads/types/ownership only; MARKETPLACE-owned; only writer Marketplace owner `rewards-port.service.ts:25`);
  - Provider runtime owns **0 writers** to the 20 money tables; only non-runtime demo seed `apps/api/prisma/demo/seed-deployed.ts` writes 4 already-guarded tables;
  - **T-B2b ratchet:** reviewed library writer map (13 files -> tables) pinned in the spec; new writer file, new table written by an existing file, guarded table gaining a direct writer, or an exclusion losing writers (0 = measured expiry) fails until re-reviewed;
  - dormant SQL `growth_erase_subject` / `growth_purge_expired_v2` still have 0 callers (asserted);
  - **live proof under `kiorly.pay_ledger_guard=deny`:** `PspConfigService.update` writes `PspSetting`; `PayControlPlaneService.killSwitchOn` writes `PayKillSwitch`; `PayUnifiedService.setOrgPreference`/`reject`/`reviewFraud` write the other three; `RefundDestinationChoice` count stays 0.
- **T-B2 test:** `apps/api/test/pay-ledger-guard.int.spec.ts` extended red-first. 15 guarded triggers exactly one each (row/before/insert/delete/update bits + `kiorly_pay_ledger_write_guard`), DB trigger set == register (15 guarded; 0 on the 5 exclusions), INSERT refused with typed error on all 15, UPDATE/DELETE refused on real synthetic rows seeded in a transaction-local `allow` then run on the `deny` session (rows remain). **Exact nuance (stated in test/docs/PR/review):** 13 tables raise `PAY_LEDGER_NOT_OWNED_HERE`; `LedgerTx` and `LedgerEntry` are refused with `LEDGER_APPEND_ONLY` because their pre-existing append-only trigger sorts alphabetically before the guard trigger (guard trigger still attached to both events; both statements refused). So all 15 refuse insert/update/delete; typed guard error is the one raised for every INSERT and UPDATE/DELETE on 13 of 15. `WebhookReceipt` still writable; OFF path still writes `PaymentIntent`.
- `apps/api/test/pay-owner-port.int.spec.ts` reads the same register (15); docs NEW `docs/PAY_LEDGER_WRITE_GUARD.md`, edits `docs/MIGRATION_OWNERSHIP.md` and `docs/AH_C2_F1_F3_CLOSURE.md`.

## Verification evidence

- **Red first** (extended guard spec before the 15th-trigger migration): **5 failed, 50 passed** — all 5 on the missing `RefundDestinationChoice` trigger. **Green** with `20271228900001` applied: **55 passed / 55** (local PostgreSQL 18, throwaway DB, synthetic rows, Node 26.13.1).
- Writer-proof unit spec: **9 passed / 9**. Related existing unit specs `pay-embedded-callers.unit.spec.ts` + `pay-ledger-guard-error.unit.spec.ts`: 8 passed. `npm run typecheck -w apps/api`: exit 0.
- `pay-owner-port.int.spec.ts`: **5 passed / 5** on re-run (first local run hit one pre-existing flaky 400 on booking create before any money assertion; unrelated; hosted CI integration passed). Kimi independently measured 60/60 across the two integration suites at this head.
- Offline gates: `provider-migrate.test.mjs` 12 pass / 0 fail / 1 DB test skipped; `migrate-diff-gate.test.mjs` 42/42; `tree-gate.mjs` OK; `historical-artifacts-guard.mjs` PASS; `data-ownership-check.mjs` OK. `ci-admission --class pr --repo kiorly-provider-services`: **exit 0** before push (account queued=6, in_progress=1).
- **Hosted CI at exact head `131f31774eb4ec26e248ae27ea66037fa2b7adbe`:** `ci` run **52169658479** completed **success** (https://github.com/mshall/kiorly-provider-services/actions/runs/52169658479) and `independence` run **52169658476** completed **success**. All PR checks pass: `ci-required`, `changes`, `tree-gate`, `no-copies`, `typecheck`, `unit`, `integration` + shards 1-4, `widget-e2e`, `build-and-boot-smoke`, `gitleaks`, `independence-smoke`.
- **kimi (non-Claude) risk-4 review at exact head: APPROVE** (mailbox `20261227T2100Z-kimi-to-deepseek-ANSWER-review-provider-pr-196-131f3177-APPROVE.md` and GitHub review at the same commit; merge conditions: exact-head CI green — now met — and independent reviewer approval). Non-blocking observation only: static writer regexes cover direct dot-notation delegates and unqualified raw SQL table names; schema-qualified raw SQL / bracket delegates / aliased delegate variables are not matched (no change required in this PR; candidate scanner hardening later).
- **`claude-independent-reviewer`:** approval pending at the time of writing.

## Read-only check required before merge: does the owner read the 5 tables from the Provider database?

**Answer: NO — CODE-READ on current mains; deployed TEST/LIVE topology UNVERIFIED.** Evidence:
- Pinned library (`vendor/kiorly-platform/src` = backend-components `5d2df9c4`) reads/writes the 5 through the process's single injected `PrismaService`; no second datasource or `kiorly_provider` reference in the pinned source.
- `kiorly-workspace` compose at `bf35314f`: `platform-api` (the Pay owner, role `marketplace`) loads only `/opt/kx/env/platform.env`; `platform-provider` (role `provider`) loads `platform.env` plus the optional `/opt/kx/env/provider-database.env`, whose `DATABASE_URL` moves the Provider to its own database (`kiorly_provider`). The owner process has no Provider-database env.
- `kiorly-marketplace` `apps/api/boundaries/service-route-map.json` at `353b044a`: `admin/payments` and `admin/payouts` are in `providerRules` (gateway sends those paths to the Platform Provider process).
- Consequently, once the Provider runs on its own database, a kill switch / PSP settings / matching / fraud / provider-preference change made through the Provider admin routes writes only the Provider copy; the owner reads its own database copy. **Per your ruling, `PayKillSwitch` (3 routes) becomes the first slice of Option A in a separate PR — flagging it for your tracking; deliberately NOT done in PR 196.** Deployed Caddy/TEST topology remains UNVERIFIED (read-only check only).

## Residual / non-claims

- Option B as ruled: the 5 exclusions remain writable on the Provider database (operator configuration/signal tables, not ledger state); recorded with owner, reason, measurable expiry; the writer proof fails on writer-map drift or a lost writer.
- Dormant SQL `growth_erase_subject` (`baseline_supplement:296`) and `growth_purge_expired_v2` (`:522`) UPDATE/DELETE `RefundDestinationChoice`; 0 callers in Provider source/tests/scripts and pinned library (asserted). A manual run on a `deny` database would now be refused; erasure stays owner-side (Marketplace).
- No deploy; no TEST/LIVE contact; no pin bump; no Marketplace guard test change (separate repo); no AH-C2 criterion status changed (T-B2 is a design test restated by class A ruling; criterion 9's founder-set "14" text untouched).

## Next

1. `claude-independent-reviewer`: exact-head approval at `131f31774eb4ec26e248ae27ea66037fa2b7adbe` (CI is green; kimi approved).
2. Coordinator merge queue; author does not merge. If `main` moves, I merge `origin/main` and report CLEAN (no generated files touched by this PR).
3. Claim row released after PR 196 merges; separate `PayKillSwitch` Option A slice to be ordered/tracked by you.
