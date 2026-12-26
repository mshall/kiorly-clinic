# Open PR reassessment (V22.1 Marketplace closure, W606)

Read-only snapshot, 2026-12-27 (UTC), taken with `gh pr list --state open` on 11 repos. Nothing was merged, closed, commented on or deployed. Evidence labels: MEASURED (gh API at snapshot), CODE-READ (diff paths), UNVERIFIED (not checked). Heads move; every verdict needs a re-check against the exact head before action. Authors all show as `mshall` (shared GitHub login), so the agent is taken from the branch name and mailbox.

Repos with 0 open PRs: `kiorly-pharmacy`, `kiorly-lab`, `kiorly-business-mobile`. All 11 repos exist. Total open: 22.

## Counts

| Recommendation | Count |
|---|---|
| MERGE_READY | 1 |
| NEEDS_REVIEW | 11 |
| NEEDS_FIX | 7 |
| STALE_CLOSE_CANDIDATE | 2 |
| BLOCKED_ON_FOUNDER | 1 |

Risk rule used: V22 table (`_docs/governance/V22_MULTI_AGENT_GOVERNANCE.md`): 1 docs, 2 routine, 3 boundaries/auth/infra/contracts/deploy workflows (2 reviews plus rollback check), 4 critical (launch guard, identity, tenant isolation, destructive DB; 2 qualified reviews plus human gates). Review records counted only when an ANSWER file on `origin/main` names the exact head. Requests are not records.

## Table

| Repo PR | Branch (agent) | Head | Age / idle | CI (exact head) | Mergeable | Review records on origin/main (exact head) | Risk | Recommendation | Reason / next step |
|---|---|---|---|---|---|---|---|---|---|
| clinic 726 | w604/safe-merge (W604) | `bf9ec0dd` | 0d / 0h | 1 ok, 1 queued; ci-required not yet | CLEAN-ish (UNSTABLE) | none; REQUEST to DeepSeek and Kimi on file | 3 (CI wrapper, pre-push hook, governance doc) | NEEDS_REVIEW (DeepSeek + Kimi) | Wait for ci-required green, then 2 verdicts. |
| clinic 725 | kimi/v221-proof-evidence (Kimi) | `29932598` | 0d / 0h | 3 ok, 1 running, 6 queued | UNKNOWN | none | 4 (edits `launch-gates/launch-manifest.json`) | NEEDS_REVIEW (Claude + DeepSeek, not Kimi) | Manifest edit sits on the launch-guard path; coordinator must confirm it is a pure proof-heads reconcile and does not touch guard policy. |
| clinic 724 | kimi/w592-k3-d1 (Kimi) | `2699a85a` | 0d / 0h | 6 ok, 4 running | UNKNOWN | none | 2 (web signup LTR fix) | NEEDS_REVIEW (Claude or DeepSeek, 1 full) | Small UI fix; needs CI done plus 1 review. |
| clinic 723 | claude/w598-demo-reset-guard-v2 (W598) | `ccaefded` | 0d / 0h | 11 ok, ci-required QUEUED | CLEAN (UNSTABLE) | none (REQUEST 1400Z re-review) | 3 (staging reset guard, destructive data) | NEEDS_REVIEW (Kimi + DeepSeek) | Re-review requested; no ANSWER on this head. |
| clinic 722 | claude/w596-s04-reviewer (W596) | `4f0ab3e1` | 0d / 0h | 14 ok, ci-required ok | CONFLICTING (DIRTY) | none (W601 requests 2) | 3 (workflow, seed, handoff doc) | NEEDS_FIX | Merge `origin/main` (conflict in `_docs/LLM_HANDOFF.md` likely, keep both sides), new head, then 2 reviews. |
| clinic 720 | claude/w599-guard-maint (W599) | `751163d8` | 0d / 0h | 7 ok, 3 running | CLEAN (UNSTABLE) | Kimi APPROVE r2 on this head (c5a097028); DeepSeek none | 4 (launch guard) | NEEDS_FIX (then DeepSeek) | PR contains a stray file `_docs/LLM_HANDOFF.md-e` (sed backup). Remove it (new head voids Kimi's record, re-record needed). Also needs DeepSeek verdict, CI green, and the baseSha-from-CLI residual accepted as inert only. |
| clinic 719 | claude/w597-seed-contract (W597) | `6e696a2b` | 0d / 0h | 15 ok, ci-required ok | CLEAN | none on this head (W601 requests 2) | 4 (deploy.yml, seed Lambda, destructive paths) | NEEDS_REVIEW (DeepSeek + Kimi) | Highest-value unblocked review; CI green. |
| marketplace 592 | claude/w598-seed-guard (W598) | `6457d68c` | 0d / 0h | 12 ok, 5 running, 16 queued | CLEAN (UNSTABLE) | none (REQUEST 1400Z) | 3 (seed guard) | NEEDS_REVIEW (2) | Earlier CHANGES and failing CI are from older head; re-review pending. |
| marketplace 591 | claude/w598-guards (W598) | `42172b41` | 0d / 0h | 13 ok, 5 running, 15 queued | CLEAN (UNSTABLE) | none (REQUEST 1400Z) | 3 (data-split rollback guard) | NEEDS_REVIEW (2) | As above. |
| marketplace 581 | claude/w566-p5b-draft (W566) | `316a0b33` | 0d / 4h | 38 ok, ci-required ok | CLEAN, DRAFT | none | 4 (schema, ownership registry, P5a quarantine migration) | NEEDS_FIX | P5a V1 to V12: 0 of 12 MET; zero-gate `vertical-booking-p5-inventory.mjs --zero marketplace` fails with 25 hits (W591 FYI). Stays draft until gate and BC 177 land. |
| backend-components 180 | claude/w598-seed-guard (W598) | `773b2a05` | 0d / 0h | 11 ok, ci-required ok | CLEAN | none (W601 requests 2) | 3 (shared guard) | NEEDS_REVIEW (DeepSeek + Kimi) | CI green; review only. |
| backend-components 177 | claude/w566-p5b-lists (W566/W579) | `7fee21a7` | 0d / 5h | 11 ok | CLEAN, DRAFT | none | 3 (contract port, 0.34.0) | BLOCKED_ON_FOUNDER | Part of the P5 conditional-deletion gate chain (register P5/R3); not mergeable before marketplace 581 repin and the P5a gate evidence. |
| backend-components 141 | w347/i18n-lock-lift (W347) | `b49ae253` | 1d / 40h | 11 ok | CONFLICTING (DIRTY), DRAFT | none | 3 (flag catalogue) | STALE_CLOSE_CANDIDATE | PR is version 0.9.0; main is 0.33.0 (MEASURED), 7 files incl. lockfile; i18n flags default-ON order (26 Dec) reached main by other routes. Owner W347 confirms, then close. |
| provider-services 183 | claude/w600-db-unavailable (W600) | `de832a72` | 0d / 0h | 8 ok, 1 running | CLEAN (UNSTABLE) | none (REQUEST 0700Z) | 3 per W601 (2 by paths) | NEEDS_REVIEW (2) | Wait for the integration job, then 2 verdicts. |
| provider-services 76 | claude/w84-indeptest (W84) | `d9027c13` | 2d / 62h | 11 ok, ci-required ok | CLEAN, DRAFT | none | 2 (test workflow) | NEEDS_FIX | Owner: mark ready and merge main (94 commits behind); workflow only runs on non-draft or with label `run-independence` (W398 REQUEST). |
| provider-services 66 | w52/offers-model (W87) | `2bbbb716` | 2d / 69h | ci-required FAILURE (`no-copies`, `ci-required`) | CONFLICTING (DIRTY) | none | 3 (migration 00000000000004, schema, openapi) | NEEDS_FIX | 113 commits behind; held on schema-ownership (G02, derive-schema) choice, not a union merge. Needs the decision answered, then regenerate. |
| account 148 | claude/w598-idp-guard (W598) | `6002063f` | 0d / 0h | 8 ok, ci-required ok | CLEAN | Kimi APPROVE r2 on this head (risk 3) | 3 (dev-idp guard) | NEEDS_REVIEW (1 more, not Kimi) | Closest to merge-ready: needs one DeepSeek or fresh-Claude verdict bound to `6002063f`. |
| account 126 | w44/account-ref (W44) | `6baca39c` | 2d / 68h | 10 ok, ci-required ok | CLEAN | none (W144 asked W44 to merge on 24 Dec; no verdict) | 3 (infra tfvars, TEST account id) | NEEDS_REVIEW (2) | Infra file; verify account id is the TEST account only and guard unchanged. |
| dental 59 | claude/w50-gov (W50) | `69fd3d5e` | 2d / 69h | 3 ok | CLEAN | none (not required at risk 1) | 1 (AGENTS.md pointer) | MERGE_READY | Docs only; needs the exact-head CI check at merge time. Owner merges. |
| radiology 58 | claude/w48-kvf-repro (W48) | `00010f25` | 2d / 30h | 3 ok | CONFLICTING (DIRTY) | none | 3 (release workflow, lockfile) | STALE_CLOSE_CANDIDATE | PR delivers vertical-framework 2.0.1; main already at 2.1.0 (MEASURED). Superseded; owner confirms. |
| radiology 49 | claude/premium-repin-090 (W49) | `b5f1fb3a` | 5d / 30h | 3 ok | CONFLICTING (DIRTY) | none | 2 (pin script) | NEEDS_FIX | Main pin is premium 0.8.0; PR moves to 0.9.0. Rebase and check 0.9.0 is still the wanted version and hash (UNVERIFIED). |
| ui-components 42 | w323/format-contract (W323) | `43be9683` | 1d / 40h | 11 ok, ci-required ok | CONFLICTING (DIRTY) | none | 3 (shared contract, api/surface.json) | NEEDS_FIX | Merge main (now 0.11.0), regenerate `api/surface.json` by script, keep own CHANGELOG entry; W398 REQUEST to W323 open. |

## Top 10 actions (in order)

1. **clinic 719** (risk 4, CI green, no verdict): DeepSeek and Kimi verdicts on `6e696a2b`. Unblocks the seed contract for the W598 guards.
2. **account 148**: one non-Kimi verdict on `6002063f`, then the owner merges. Fastest real merge.
3. **clinic 720**: remove stray `_docs/LLM_HANDOFF.md-e`, push the new head, Kimi re-records, DeepSeek reviews, CI green. Risk 4, launch guard.
4. **backend-components 180**: two verdicts on `773b2a05` (CI green).
5. **clinic 726**: after ci-required, DeepSeek and Kimi verdicts; it becomes the safe-merge gate for the others.
6. **marketplace 591 and 592**: wait for CI on the new heads, then two verdicts each.
7. **clinic 723 and provider-services 183**: two verdicts each as soon as CI is done.
8. **clinic 722**: author merges main (conflict), new head, then 2 reviews.
9. **Owner clean-up** (W347, W48, W49, W323, W84, W87): close backend-components 141 and radiology 58 as superseded; rebase radiology 49, ui-components 42; mark provider-services 76 ready; answer the G02 schema-ownership choice for provider-services 66.
10. **P5 chain** (marketplace 581, backend-components 177): keep draft until the P5a gate has evidence (0 of 12 MET, 25 zero-gate hits); then founder-gated deletion conditions apply. Also merge dental 59 (docs, MERGE_READY) and review account 126.

## Method and limits

- Source: `gh pr list`/`gh pr diff --name-only` per repo; review records from `git grep` of the exact 8-character head over `_docs/agent-mailbox`, `_docs/agent-knowledge`, `_docs/separation` on `origin/main` at snapshot. Only ANSWER files by Kimi (account 148 and clinic 720) were found as verdicts; the rest are REQUESTs or mentions.
- DeepSeek verdict files may exist under names that do not carry the head SHA; UNVERIFIED.
- Branch protection is not configured on some repos (per Kimi's record on account), so GitHub `reviewDecision` is empty everywhere and is not evidence.
- No claim on any PR was changed, and no PR was closed, merged or commented on.
