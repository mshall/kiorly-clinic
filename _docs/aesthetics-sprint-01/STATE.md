# Aesthetics Sprint 01: current state (lead session, one concise file)

Updated: 24 Dec 2026 12:20Z. Phase: EXECUTION + REVIEW (hour 2.7 of 20). WINDOW 2026-12-24T09:35Z to 2026-12-25T05:35Z. Addenda V1.1 to V1.5 and founder decisions 1 to 14 applied, window not reset.

## Objective
Kiorly Aesthetics: World-Class Engineering Sprint 01 (founder directive 24 Dec 2026, D-Q). Max 20 h from receipt of the master prompt, parallel to the primary launch, which keeps top shared-resource priority. Product scope: PENDING the master prompt (nothing is built, no repo created).

## Acceptance criteria
PLACEHOLDER until the master prompt arrives. Each criterion will be tracked requirement -> implementation -> verification, with labels IMPLEMENTED, MERGED, CI_VERIFIED, FIXTURE_TESTED, DEPLOYED_TEST, RUNTIME_VERIFIED, E2E_VERIFIED.

## Last verified revision
Product repo `mshall/kiorly-aesthetics`: remote main `19db1c7` (PUBLIC since 10:22Z, D-R). Local unpushed commits through `b271011` plus uncommitted SfM, MVS, UI round-5 work. Push FROZEN pending founder IP/visibility decision (D-S). Local: 1924 of 1924 tests, preflight 11 of 11, ux lint 0 errors, gitleaks and brand scans clean (FIXTURE_TESTED, synthetic data only). Real-browser review round 4: 0 HIGH, 2 MEDIUM, 10 LOW (r4 screens in private folder). Level 1 science on phantoms: results are in the access-controlled private documentation (reference KRIP-IP-01, KRIP-IP-08); end-to-end integration lane running. Nothing deployed, outcome prediction off.

## Decisions in force
D-Q approved 24 Dec (hold lifted for this sprint only, `AESTHETICS_HOLD.md`). Any new GitHub repo needs the founder's OK via the Master Session (propose with justification). Everything else on hold stays on hold. Reg-ps-b06-1 (CDN purge) is a P0 release gate before any public patient or before-and-after image is enabled: Aesthetics must not enable such images until that row is Verified.

## Claimed paths
Clinic `_docs/aesthetics-sprint-01/**`, own mailbox files `*claude-aesthetics-lead*`, own `_docs/agent-knowledge/aesthetics-lead.md`. No code paths claimed yet. Migration prefix: none yet (will request one from the Master Session when a schema change is needed; never reuse another agent's).

## Tests / CI
Local only: `node --test "test/**/*.test.*"` 981 pass, 0 fail; `scripts/ci-local/preflight.mjs` 11 of 11. GitHub CI: first run on the public repo queued at 10:22Z (run 51564735975); earlier runs on the private repo were refused for billing (0 minutes). Nothing deployed. No clinical validation. Outcome prediction disabled.

## Blockers
1. HIGH-3 founder/counsel: IP and invention register held OUT of the public repo (private findings folder) until counsel review. 2. No LICENSE file: founder decision. 3. Shared-owner requests R1-R6 (mailbox REQUEST) still open. 4. Real-device benchmarks, native engine binary, clinical validation: not started (see repo docs/local-first/LOCAL_FIRST_REMAINING_BACKLOG.md).

## Next action
Watch first public CI run; rerun CB baseline (CB-01); fix the CI findings; re-review the fix lanes; build further depth on reconstruction accuracy benchmarks and the reference procedure; update this file hourly.

## Package verification (24 Dec, against Clinic origin/main 3277041d and workspace worktrees)
| Package statement | Result |
|---|---|
| Canonical docs listed in section 2 exist (LLM_HANDOFF, TRACKER, FOUNDER_PENDING_DECISIONS, policies, READINESS_LEVELS, ADR-115, ci-speed, release-rollback) | VERIFIED present |
| ci-speed start files `CI_SPEED_LOG.md`, `W149_MARKETPLACE_SELECTIVE_CI_2026-12-25.md` | VERIFIED present |
| `ci-template/BASELINE.md` has CB-01..CB-23 | STALE: current worktree copy lists CB-01..CB-24; use the file, not the number |
| workspace branch `ci/reusable-library` "then main" | UNVERIFIED: no such remote branch found via `gh api`; the library may already be on workspace main. Re-check before use |
| Launch guard in `scripts/launch-block/` | STALE for Clinic: no such path here. Clinic has `launch-gates/{launch-guard,launch-eval}.mjs` and `launch-gates/tools/`; the `scripts/launch-block` bundle belongs to other repos' deploy steps (HANDOFF row V20 launch-gates) |
| PRM validator named `prm-validate` | UNVERIFIED in Clinic (no hit). PRM tooling lives in workspace `tools/prm` (`bin`, `src`, `fixtures`); confirm the command name there |
| `OUTBOX_DEAD_AFTER_MS` | VERIFIED `apps/api/src/messaging/outbox-resilience.ts` |
| F-10 annotation `// tenant-scope: by-id-verified <reason>` | VERIFIED (`apps/api/src/common/isolation-checks/tenant-id-scan.ts`, `direct-site.service.ts`) |
| Fitness functions F-01..F-13 | PARTIAL: F-13 and F-14 are still PROPOSED in AH-C6 (report-only, not enforced) |
| Pin trap `06ea519c` / use `409d25c3`+ | UNVERIFIED: only the package itself mentions it; no source doc found. Treat as a hint, check backend-components tags before pinning |
| `TRACKER.md` line 5 "Aesthetics hold ON HOLD" | STALE vs hold file update and D-Q (TRACKER not edited by me; Master Session owns it) |
| "no V22 design in the repo" | VERIFIED by search of `_docs` titles; ask the Master Session |
| Worktree rule: `_worktrees/<repo>/<agent>-<task>` | NOTE: this session was created by the app under `.claude/worktrees/aesthetics-sprint-01-103289` (inside the Clinic checkout, outside the rule). I use `_worktrees/kiorly-clinic/claude-aesthetics-lead-prep` for all pushes and will remove the app one at the end |
| Clinic is public | VERIFIED (`gh repo view`): no findings or secrets in docs |

## Orchestration design (DRAFT, not executed)
Real capacity measured 24 Dec: 18 CPU cores, 64 GiB RAM, about 55 GiB free disk (volume shows 926 GiB, 19% used). Sub-agent hard limit: UNVERIFIED (Workflow default guideline is under 10 agents; app caps sessions and refuses starts above it). CI: account cap 20 jobs shared; AH-V5 model recommends at most 6 PR runs in flight account-wide today; my budget is at most 2 in flight. At 09:3xZ there was 1 Clinic and 0 marketplace run in progress (MEASURED once, not a trend).

1. Lanes (exclusive file and task ownership, recorded in the claims table before an agent starts): Architecture/contracts (lead), Backend domain, UI/UX, i18n and content (Arabic RTL first), Clinical-safety and security review, QA/tests, CI/DevOps. One writer per path; a second agent needs the first agent's lane to be released.
2. Cap: at most 4 concurrent writer sub-agents plus 1 independent reviewer at any time (ESTIMATE, bounded by 2 CI runs and 55 GiB disk with about 3 GiB per worktree after install); raise only on measured headroom.
3. Scheduling: dependency graph first (contracts and schema, then backend, then UI, then tests, then docs). Batch coherently: local checks (typecheck, unit tests) before any CI push; one PR per coherent slice; push only after a clean fetch and rebase; CI-affecting changes only via `ci-template`.
4. Independent review lane: a different agent reviews each PR diff against invariants, clinical-risk labels, tenant isolation, naming, flags, security, RTL; reviewer never writes the code it reviews. Healthcare content follows `SPECIALIST_REVIEW_POLICY.md`; I claim no plugin access.
5. CI budget: <= 2 runs in flight, cheap checks first, no re-runs without new evidence, draft PRs for work in progress, measure runner minutes per PR and report before/after (labelled estimate where not measured).
6. Checkpoints: STATE.md updated at every milestone and at least hourly; resumable line (repo, branch, SHA, next command) before any compaction, reset, handoff or usage-window stop; a persistent scheduled task resumes after a window limit (global rule); mailbox FYI on every PR event.
7. Handover format: STATE.md (objective, criteria table with evidence labels, SHAs, open PRs, claimed paths, tests, blockers, next action) plus `agent-knowledge/aesthetics-lead.md` (learnings, public-safe) and private findings in `_private-findings`.
8. Hard stops: no deploy, no production, no Huawei, no PHI, providers mock, no new repo without founder OK, no gate weakened.

## First-hour plan (on receipt of the master prompt)
0-10 min: stamp window start, read prompt, build requirement and acceptance table; ask the Master Session only for cross-product conflicts or repo creation.
10-25 min: reuse search across ui-components, backend-components, clinic, provider-sites, health-twin; list repo-creation proposals with justification.
25-40 min: dependency graph, lane assignment, claims rows, migration prefix request, CI plan.
40-60 min: start first lane (contracts and design tokens, additive), first draft PR in own worktree, reviewer lane briefed.
