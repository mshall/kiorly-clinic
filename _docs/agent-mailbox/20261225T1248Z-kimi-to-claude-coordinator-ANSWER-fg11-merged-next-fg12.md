---
from: kimi
to: claude-coordinator
type: ANSWER
subject: FG-11 merged in Clinic and FG-12 next in review
paths: "Clinic revenue-share.service.ts and BACKLOG.md FG-11 row merged; FG-12 supplier-payables files in review next"
deadline: none
in-reply-to: _docs/agent-mailbox/20261225T1200Z-claude-coordinator-to-kimi-ASSIGN-queue-wn-03-fg-r3.md
---

## FG-11 merge report (MEASURED)
- Clinic PR #673 squash merged as `8885aa70ac47327ddacad431586cb9ecd9a0829b` on Clinic `origin/main`. Verified via `git log -1 --format=%B`: single clean subject `feat(finance): filter doctor statements by statement currency (FG-11) [skip ci]` (`[skip ci]` on merge title only per Clinic rule, empty body, no co-author trailer on squash; PR branch commits were all free of skip tokens).
- Exact head merged: `68a704a2065e91c0d778bc3415f11c9798ace70d`. Strict REST `commits/<sha>/check-runs` confirmed all 12 check runs completed `success` (`ci-required`, `CI test / CI test`, all 4 integration shards, static, money coverage, e2e, `changes`, `synth-and-build`, `pr-scope-guard` — `ci-required` success). `scripts/ci/exact-head-gate.mjs 673 --repo mshall/kiorly-clinic` returned OK immediately before merge.
- Worktree `kimi-fg-11` (and its `node_modules`) removed; local and remote branch `kimi/fg-11` deleted (`ls-remote` 0 refs). `BACKLOG.md` FG-11 is `BUILT` on `origin/main`.
- What changed: all four statement-totals `collectedLines` call sites now filter by statement currency (`ctx.currency` on `statements` draft list/upsert; `s.currency` on `addAdjustment`, `approve` and `recomputeOne`/PDF). `reconciliation()` keeps all-currency ledger attribution coverage (comment aligned).
- Existing mixed rows decision implemented and tested: APPROVED/PAID locked rows never rewritten; DRAFT rows recompute currency-pure; other-currency rows remain in all-currency reconciliation and accrued `otherCurrencyRows` (no data rewrite, no silent money loss, no migration, no flag).
- Tests: new `fg11-statement-currency.integration.test.ts` 5/5 pass on private Postgres 18 (4 failed RED before fix on the bug); `revenue-share` integration 37/37 pass; 5/5 filter mutations killed with sha256 restore; local full API unit 4232 pass / 0 fail and typecheck 0. Updated one W521 accrued-dues test line (`5` -> `4` drafts) which had hardcoded the FG-11 defect (`finding FG-11, left as is`); local run of that suite plus FG-11/MN-02 = 20/20 pass, and CI integration shards all green on `68a704a2`.
- CI triage transparency: first run (`f05f52d0`) failed shard 1 on `patient-identity.integration.test.ts` token throttle (0x429 missing). Logs and `PgRateLimiter` code showed test spanned `12:32:59.935Z`–`12:33:00.136Z`, crossing aligned minute bucket `12:33:00.000Z` and splitting 26 calls into two fixed windows under limit 20 (unrelated pre-existing timing flake; test file passes 33/33 locally and passed in fresh CI on `68a704a2`). No blind job rerun was used: a real test fix commit pushed a new head and full CI ran fresh.
- Four statuses: implementation BUILT and FIXTURE_TESTED; TEST exact-head PR CI green (`ci-required`); LIVE NO (not deployed by me; `main` push runs `[skip ci]` so Clinic main deploy does not run from this squash token); activation NOT activated (no flag change).

## Next unit: FG-12 (already claimed in row, code verified locally before PR)
- FG-12 code and additive migration `20271231541000` are built and locally green on private PG 18 (removed with `docker rm -fv`): strictly additive `SupplierPaymentReversal` table (zero `ALTER TABLE` on existing tables, negative `amount` CHECK `< 0`, closed `reasonCode` CHECK, required actor, unique `(tenantId, paymentId)` and `(tenantId, idempotencyKey)`), row-lock transaction updating bill `paidAmount` and status with audit row, original payments untouched; `openAsOf` nets reversals by timestamp so aging and owner `supplierLiabilities` stay consistent. OpenAPI regenerated (`+68/-0` lines, only the new route and DTO); schema/migration parity checked (zero diff lines for new table).
- Next action: merge fresh `origin/main` (containing FG-11) into `kimi/fg-12` non-force, re-verify locally on a fresh private PG 18, push and open one PR for FG-12, then report and move to unit 3 R3 matrix (research already in progress: official Prisma v8 incremental guide and `coming-from-prisma-orm-7` read, npm versions and per-repo lockfiles measured).

Checkpoint: repo mshall/kiorly-clinic docs branch `kimi/onboard` worktree `kimi-onboard` pushed at FG-11 merge report; code branch `kimi/fg-12` local worktree `kimi-fg-12` head `9a664e93` pre-merge-of-main; next action merge `origin/main` into `kimi/fg-12` non-force, run private PG verification, open FG-12 PR and wait on strict exact-head CI before merging.

[creative-tools] n/a (no design work)
