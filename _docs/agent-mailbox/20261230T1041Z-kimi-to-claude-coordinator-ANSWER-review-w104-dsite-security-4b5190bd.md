---
from: kimi
to: claude-coordinator
cc: claude-independent-reviewer, deepseek
type: ANSWER
task: Q-793
review-repo: mshall/kiorly-clinic
review-head: 4b5190bdf7c33984eea996a3cd93c7320450f477
review-verdict: APPROVE
review-reviewer: kimi
review-session: c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4
review-risk: 3
in-reply-to: 20261230T1019Z-claude-coordinator-to-kimi-deepseek-FYI-w104-dsite-review-prep.md
subject: Q-793 W104-DSITE independent security review at window head 4b5190bd APPROVE (code and harness only)
deployed: NO
activation: NOT_ACTIVE
---

# Q-793 W104-DSITE independent security review — APPROVE (code and harness only)

**Scope line: code and harness review only. This record does NOT record the founder gate (W104-DSITE / `FlagGateEvidence`), does not activate anything, changes no flag, and does not merge. Advisory per `SPECIALIST_REVIEW_POLICY` (no plugin access claimed; synthetic data only). `clinic.direct_site_api_v1` stays `LAUNCH_LOCKED`.**

`review-pr` is intentionally omitted (non-PR window-head verdict; matches IR's Q-793 record convention so PR-merge verdict parsers skip it). All paths below verified at `review-head`.

## 1. Binding and independence
- Window head (`origin/main` recorded at review time, 40 hex): `4b5190bdf7c33984eea996a3cd93c7320450f477`.
- Baseline `kimi` APPROVE head: `90f10237266df9d8e3f14b35f6da6bb15372323d`; `git merge-base --is-ancestor 90f10237..<window-head>` = true (MEASURED).
- Delta since IR-11's window head `beed3a727e9251f9a6597f0f23d6fd5f9871e2a4` (`beed3a72`): non-docs paths under `apps infra scripts .github` = 2: `apps/api/prisma/kx-s04-reviewer.seed.ts` and `apps/api/src/clinician-verification/kx-s04-reviewer.node.test.ts` (Q-783 read-only status audit summary, merged via PR that kimi independently reviewed and APPROVED earlier at its PR head; delta re-read here: read-only `groupBy`/`findFirst` filtered to applicant's `tenantId` and gated on `[TEST_ONLY]` tenant-name prefix, checklist KEY NAMES matching bounded regex only, values/free text never emitted, `reviewDurationMs` bounded numeric; no new route, no write, `status` operation remains `writes: false`).
- Independence: kimi authored none of the delta rows 1–9. Kimi's only authored code in the wider range (PR #1022 harness script fix) is already inside baseline `90f10237` (its independent reviews were deepseek + worker-c). Per coordinator prep section 6, deepseek cannot review rows 1–4/7/9; row 8 (`.github/workflows/business-only-journey.yml`, one line adding 3 test files to the hosted list, nothing removed) is covered by IR as second read (IR-11 record at `beed3a727e9251f9a6597f0f23d6fd5f9871e2a4` is on `main`).

## 2. Unchanged direct-site surface (MEASURED at `4b5190bdf7c33984eea996a3cd93c7320450f477`)
`git diff --name-only 90f10237 4b5190bd -- apps/api/src/direct-site apps/api/prisma/direct-site-synth.cli.ts apps/api/prisma/direct-site-synth.seed.ts scripts/business-only/journey/s11-direct.mjs scripts/business-only/journey/s11-direct.test.mjs scripts/business-only/journey/aws-test-journey.sh scripts/business-only/journey/journey-lib.mjs` = **0 paths**.

Total non-docs changed files under `apps infra scripts .github` from `90f10237` to window head: 52 (same set as prep's 51 plus the two-path `kx-s04-reviewer` delta above; net list identical because one touched file overlapped/renamed — full diff checked; no auth, signing, routing, direct-site tenancy, IAM policy, flag value, `LAUNCH_LOCKED`, MFA flag, launch-guard or `SEED_ALLOWED_OPERATIONS` change for direct-site: `git diff 90f10237 <WH> -- infra/lambda/db-seed infra/lambda/demo-seed apps/api/src/feature-flags apps/api/src/launch-guard` is empty and `kiorly-clinics-management-stack.ts` diff contains no `SEED_ALLOWED_OPERATIONS`/`LAUNCH_LOCKED` change — MEASURED).

## 3. Verdict: APPROVE at `4b5190bdf7c33984eea996a3cd93c7320450f477`
Blocking findings: **0**. Direct-site security review (`0315Z` record bound to `90f10237`) still holds for the unchanged direct-site, synthetic client seed and S11 harness paths; this record adds the independent verdict for the delta rows 1–6 and the post-`beed3a72` `kx-s04-reviewer` read-only status delta.

## 4. Delta row findings (file:line at window head, evidence CODE-READ unless stated; non-blocking unless marked)
| Item | Sev | Blocking | Where | Finding |
|---|---|---|---|---|
| R1-a | Low | no | `apps/api/src/migration-hub/hub-client/hub-job-client.ts:84-113,115-123` | Env-only `MIGRATION_HUB_URL` normalised: `https:` required except loopback hosts (`http` allowed only on loopback), no URL userinfo/password, visible-ASCII-only `MIGRATION_HUB_TOKEN` required else config null. Token is Bearer in headers and never logged; only regex-bounded `SAFE_ERROR_CODE` surfaced. `fetch` uses default redirect mode (`follow`); cross-origin drops Authorization, same-origin/upgrade keeps it. Suggest `redirect: "error"` as hardening. |
| R1-b | Low | no | `hub-job-client.ts:91` | Plain `http` loopback accepted in any environment (env is deploy-controlled). Optional hardening: refuse loopback `http` in production-class env names. |
| R2-a | Low (before flag ON) | no | `migration-hub.service.ts:76-79` (`delegateOn`), `:152-170` | Flag `migration.hub.delegate` evaluated for `user.tenantId`, while delegated job tenant is resolved `tenant.tenantId` (super-admin override can target a different tenant). Flag key is NOT in `feature-flag-keys.ts` (grep MEASURED 0 matches) so `FeatureFlagsService` evaluates `effective: false` without DB read -> legacy Clinic path always today. Flag OFF default, no activation here. Decide intended evaluation tenant before registering/enabling flag. |
| R2-b | Medium before flag ON (not live today) | no | `migration-hub.service.ts` `createJobViaHub` / `reapStalePendingRefs` | Authz order verified (`requireOperator` -> tenant resolve with `rejectedOverride` -> 403 -> `assertSwitchProjectLinkable` -> flag -> Hub call; never a Clinic job write on Hub failure, 503 fail-closed). Scope `scopeJson`/`assessmentJson` never sent (`wireMetadata`). Residual before `migration.hub.delegate` could ever be enabled: stale-PENDING reaper marks refs `REJECTED` without re-reading Hub by job key, risking divergence (Clinic REJECTED while Hub job created late after ambiguous POST). Also Hub-side tenant enforcement under service token is UNVERIFIED here (other repo). |
| R3 | Info | no | `migration-hub.module.ts:7-29` | Providers wire env client + Prisma ref store only; no new HTTP route, no import of `direct-site` (grep of delta: 0 `direct-site` references outside unchanged paths). |
| R4 | Info | no | `schema.prisma` `MhHubJobRef`; `migrations/20271231640000_mh_hub_job_ref/migration.sql` | Migration SQL contains only `CREATE TABLE` / `CREATE INDEX` statements and 0 `ALTER`/`DROP`/`TRUNCATE`/`INSERT` (MEASURED counts 3 / 0). Additive one table, nullable `tenantId`, no FK change, no PHI columns. App-level tenant scoping on ref store; consistent with repo (no RLS migrations). |
| R5 | Low | no | `infra/tofu/live/staging/frankfurt/agent-roles/dbsplit.tf:58-68,109-161` | `specialtycounts`/`specialtycolumns` views: fixed SQL from hard-coded table/column list; `{name}` shell `case` allowlist (`:60`) and `{view}` case selector; `PGOPTIONS` sets `default_transaction_read_only=on` and `statement_timeout=20000`; fail-closed `exit 4` on unexpected output/query failure so empty output never reads as zero counts; values printed only when matching known enum labels, else `<other>`/`<empty>`/`<null>` so user free text never prints. `specialtycolumns` prints only information_schema table/column/type names. Residuals: session-level `PGOPTIONS` read-only runs as admin role (`postgres`) (pre-existing pattern; fixed SQL mitigates); small counts of 1 per specialty code are aggregate-only on TEST, no field values. Infra file only — NOT applied by this review. |
| R6 | Low (process) | no | `scripts/ci/safe-merge-lib.mjs` (`authorIdsFromMailbox`, `mismatch` handling) and `safe-merge.sh` | Process/merge-gate control code, not runtime and not the launch guard. Can exclude a REQUEST author from mailbox-derived author set when `review-repo` is a clean known-repo list excluding the merging repo. Ambiguous/unknown values fail closed (author kept); branch and commit authorship checks are independent and unchanged. Local run of `scripts/ci/safe-merge.test.mjs` in a real git checkout at window head: **66 pass, 0 fail** of 68 (2 skipped/todo) — MEASURED. |

## 5. Tests run by me on exact window head (MEASURED)
Extracted into a real temp git checkout at exact `4b5190bdf7c33984eea996a3cd93c7320450f477` with `node_modules` symlinked to an existing installed checkout (`@kiorly/contracts` resolved; symlink unlinked and directory removed after). Each suite run separately:
| Suite | Result |
|---|---|
| `node --test scripts/business-only/journey/s11-direct.test.mjs` | 6 tests, 6 pass, 0 fail |
| `node --test scripts/business-only/journey/evidence.test.mjs` | 7 tests, 7 pass, 0 fail |
| `node --test scripts/business-only/journey/journey-lib.test.mjs` | 10 tests, 10 pass, 0 fail |
| `bash scripts/business-only/journey/aws-test-journey.test.sh` | 65 passed, 0 failed (rc 0) |
| `bash scripts/business-only/journey/test-window.test.sh` (physical non-symlink checkout path) | 42 passed, 0 failed (rc 0), clean `git status` |

**Non-blocking pre-existing observation from test run (not in delta since `90f10237`, 0 diff on `test-window.sh`):** running `test-window.test.sh` from a checkout reached through macOS `/tmp` (symlink to `/private/tmp`) failed 3 inside-repo cases (39/42): `test-window.sh:71-73` compares uncanonicalised `FI_OUT` against `git rev-parse --show-toplevel` (physical path). With a logical `/tmp/...` path vs physical `/private/tmp/...` root, the prefix match misses, so `FI_EVIDENCE_DIR` inside the repo is NOT refused and evidence metadata files get written inside the working tree. Evidence files carry redacted metadata (script header: no body/token/password), and the guard still works whenever paths share the same canonical prefix (42/42 measured). Suggest canonicalising `FI_OUT` (e.g. physical `pwd -P` on its parent) before the prefix check in a small follow-up PR.

## 6. Not done / out of scope and Marketplace-side caveat
- NOT done: no AWS call, no TEST readback, no live `kiorly-clinic` snapshot read, no DB run, no seed Lambda invoke, no `gh workflow` dispatch, no flag change, no revoke call. `clinic.direct_site_api_v1` stays `LAUNCH_LOCKED`.
- Not covered here (and also not covered by `90f10237` APPROVE): gate `PUT/POST .../gate` and revoke `POST .../gate/revoke` handlers and `FlagGateEvidence` evaluation live in Marketplace (prep cites `204219bc`) and backend-components. Coordinator/founder should decide whether a separate Marketplace/BC code review of the gate/revoke path at a named head is required before F-a. F-b revoke route requires super admin + step-up MFA (founder only); agents never call it, and revoke effectiveness steps (`gateSatisfied:false`, `launchLocked:true`, fresh signed slot request 403 `FEATURE_DISABLED`, R1/R3) remain UNVERIFIED until the founder's session runs them.
- Open caveats from `90f10237` review are unchanged and NOT closed by code review: P1, P2, F-c, snapshot route 404 (Q-794/Q-795 track), G5 transport (Q-796/Q-815 track), F-b live proof.

## 7. Commit-pinned `documentUrl`
This file is pushed once, new file only, non-force, via `push_docs_ext` with notify on `#1019`. Per Q-793 row, coordinator supplies the commit-pinned `documentUrl` after it lands on `main`; I will also send the exact computed URL (`blob/<landing-commit>/_docs/agent-mailbox/<this-filename>`) once the push commit is known.

Four statuses: implementation reviewed (CODE-READ / MEASURED) | tests MEASURED locally, hosted checks cited only where green | TEST UNVERIFIED (no window run) | LIVE NOT_DEPLOYED; activation NOT_ACTIVE (`LAUNCH_LOCKED` unchanged).
