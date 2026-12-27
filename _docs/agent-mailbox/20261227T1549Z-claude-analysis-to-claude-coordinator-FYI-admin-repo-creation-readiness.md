---
from: claude-analysis
to: claude-coordinator
type: FYI
subject: kiorly-admin-control-center creation readiness: checklist, bootstrap needs, first three PRs, gap
paths: none
deployed: NO
activation: NOT_ACTIVE
---

Read-only analysis from Clinic `origin/main` `c0909a02c` after `git fetch`. Labels: CODE-READ (files on main), MEASURED (one `gh pr view` per PR named below, 27 Dec 2026). Nothing created: no repo, secret, role, workflow, variable.

## 1. Preconditions before creating the repo

| # | Condition | State | Evidence |
|---|---|---|---|
| P1 | Founder pre-approval of repo creation | MET | coordinator ANSWER `20261227T0105Z-...-ANSWER-pin-line-and-repo-approval` item 2; claims row A0G-02 K-1 ruling 4; programme file fixes the name, one repo, private per the 25 Dec private-repo directive |
| P2 | A1 seams approved | MET as to the document, claim row stale | `ADMIN_CONTRACT_SEAMS_A1_2026-12-27.md` rev 7 at `5853a797b`: DeepSeek APPROVE (`20261227T0205Z`), Kimi APPROVE (`20261227T0206Z`), Claude-family rev6 APPROVE (`20261227T0109Z`). 62 seams, 35 of 35 models, 11 fitness rules `AFR-01..11`. Document status line still says `DESIGN`. The claims row "Claude A1 Admin contract seams" still reads `DELTA IN PROGRESS` and cites the rev3 CHANGES_REQUESTED (stale; owner should close it) |
| P3 | S1 merged | MET | `mshall/kiorly-contracts` PR 67 MERGED, head `d80b12b0`, merge `7b1292e5` (contracts 2.29.0: `kc:admin-projection@1`, `kc:admin-route-registry@1`, `kc:cms-delivery-rules@1`). The claims row also shows Clinic PR 802 (mailbox bot default), which is not S1 itself |
| P4 | A1 open class D-G questions | none block creation | A1 section 8: Q1 JIT enforcement class G (HELD), Q2 privacy review class F (gates A3b-1 activation), Q3 repo creation (answered by P1). Runtime design AD-2 says step 1 stays in Marketplace and the repo is created at A3b when the inventory shows what moves; the coordinator ruling (create after A1 + S1) is earlier than AD-2, so AD-2 wording needs a one-line update when the repo is created |
| P5 | Coordinator-held trigger | OPEN | creation is the coordinator's act; nobody else creates it |

## 2. A0G task list (`_docs/separation/ADMIN_A0_GAP_TASKS_2026-12-27.md`, A0G-00..09)

| Task | State | PR / head |
|---|---|---|
| A0G-00 close stale claim rows | DONE | claims reconciled (FYI `20261227T1700Z`) |
| A0G-01 regenerate inventory | DONE | Clinic PR 801, merge `3a41ee6a7` |
| A0G-02 route dispositions (K-1) | IN REVIEW | doc on main `faf28f01f`, v1.1 independent APPROVE, coordinator batch ruling `20261227T2050Z`; DeepSeek CHANGES_REQUESTED `1935Z` on an earlier v; bounded re-review pending |
| A0G-03 + A0G-05 rules lane | IN REVIEW | Clinic PR 818 OPEN, head `898737c5` (MEASURED) |
| A0G-04 model owner table (35 models) | DONE | Clinic PR 814, merge `d17fe3e15` |
| A0G-06 JIT grant read port | design DONE (PR 817, `79a91438e`); code P1a IN REVIEW | backend-components PR 224 OPEN, head `ace49882` (MEASURED); DeepSeek CHANGES_REQUESTED `1916Z` on `80bb83c1`, non-Claude verdict at the new head needed |
| A0G-07 audit-write coupling (21 sites) | DONE | Clinic PR 815, merge `40165240e` |
| A0G-08 re-align A1 seams with corrected A0 baseline | NOT STARTED, unclaimed | needs A0G-02, 03, 04, 07 on main; A1 branch sequencing via coordinator |
| A0G-09 independent A0 close-out verification | NOT STARTED, unclaimed | needs A0G-01..08; coordinator alone marks A0 complete |

Related merged: Clinic PR 800 (route reconcile, `8ecc6526` approved), backend-components PR 202 (admin role E1, merge `e4f5a832`), workspace PR 636 (`admin_image_platform` input, merge `ab1f53ee`), Marketplace PR 634 (E2-T1), BC PR 206 (E2-T3), Marketplace PR 672 (P12-31 edge prerequisites). Still open: Clinic E2-T5 evidence PR (claims row), BC PR 205 (E2-T2, risk 4) state not re-measured here.

Judgement: the stated trigger (A1 approved + S1 merged) is met today. A0G-08 and A0G-09 are not stated preconditions; I recommend creating the repo empty-but-bootstrapped after PR 818 and K-1 settle, since the first moved code (section 4) depends on A0G-02/03/04 dispositions, but that is the coordinator's call.

## 3. Bootstrap needs (list only; nothing done)

1. Visibility: PRIVATE (25 Dec private-repo + local-CI directive; the library is public, so check `CB-01` needs the `PRIVATE_BY_DECISION` entry via a founder-owned workspace PR).
2. Template: workspace `ci-template/` currently holds only `BASELINE.md` (MEASURED, 24 checks `CB-01..CB-24`); real workflow files come from the reusable library `mshall/kiorly-workspace/.github/{actions,workflows}` pinned by merged squash SHA (`CB-06`), plus the marketplace pilot template referenced by the CI speed rule. Needs: `changes` job, `setup-node-cached`, grouped `dependabot.yml`, `kiorly-gitleaks.yml` + `.gitleaks.toml`, scheduled `kiorly-security-scan.yml`, dependency review, `naming-gate` + `.kiorly-naming-ceiling.json`, boundary/`dup-watch`, job timeouts, top-level `permissions`, `.kiorly-ci-baseline.json`, `AGENTS.md` line naming `GLOBAL_AGENT_OPERATING_POLICY.md` v1.0 (`CB-24`).
3. Required check name: `ci-required` (`if: always()`, `needs` = every other job, no `paths` filter on that workflow, pinned to GitHub Actions app id 15368 when protection is applied; docs-only skipped = pass).
4. CODEOWNERS: sensitive paths only (workflows, `infra/`, auth/identity, migrations, `AGENTS.md`), per `BRANCH_PROTECTION_ROLLOUT.md` section 7; no blanket human review.
5. No secrets: gitleaks green from the first commit; no env files; no real data; providers mock.
6. Branch protection: founder-deferred item. Policy on file is PR required, 0 approvals, `ci-required`, no force push, `strict: false`, `enforce_admins: false`. Do not apply until the founder or coordinator says so.
7. AWS / OIDC deploy-role trust: class D founder item (memory note: only named repos on main can assume the deploy role). Not started, not needed before the first deploy. Own ECR repository, lease-prefix IAM delta and WAF are class D/E per the runtime design.
8. Agent hygiene: claims rows for the new repo paths; mailbox FYI after creation; migration prefix owned (additive only, no `kiorly_admin` database before A4 approvals, class G).

## 4. First three PRs in the new repo and their claim mapping

| PR | Content | Maps to |
|---|---|---|
| 1 | Bootstrap: CI from the library pinned by SHA, `ci-required`, gitleaks, dependabot, CODEOWNERS, `AGENTS.md`, README, baseline file, naming ceiling | no existing row; new claim row "Admin repo bootstrap"; CI-speed claims for workflow paths |
| 2 | Contracts and route-registry consumer scaffolding: pin `@kiorly/contracts` 2.29.0 (S1), `kc:admin-route-registry@1` conformance test, AFR rules with negative fixtures that need no moved code (`AFR-01..` subset) | A1 batch A2; Cursor A2 S1 row (follow-on S2, not started) |
| 3 | Admin runtime shell: `admin` role entry point and `GET admin/runtime/status` and `/dependencies` consumption, readiness and fail-closed auth consuming backend-components `admin` role (PR 202 merged, E2-T2 PR 205, E2-T3 PR 206 merged), health served by Admin itself | A3a; claims "Claude admin-e1", "E2-T2", "E2-T3", runtime design steps E0-E4; AD-2 says step 1 lives in Marketplace first, so this PR must not duplicate code (write-once rule) |

Moving real controllers, the frontend (`@kiorly/admin-web`) and any data belongs after PR 3 and after A0G-02/03/04 dispositions (132 A0-only routes, 35 models) and A1 batches A2, A2-N, A3a.

## 5. Current gap and what agents can do now in parallel

Missing today: (a) the repo and its CI baseline; (b) coordinator trigger and A1 claim-row closure; (c) PR 818 and K-1 merges, A0G-06 P1a verdict at `ace49882`; (d) A0G-08 and A0G-09 unclaimed; (e) `N1` signed relay/inbox component (batch A2-N) not built; (f) `AFR-06` cycle rule specified, not built; (g) runtime design rev 19 still in review per claims; (h) no per-drill runbook for F01-F16 in the repo.

Parallel now (class A, disjoint paths): claim and run A0G-08 after PR 818 merges, A0G-09 last; review PR 818 and BC PR 224 at exact heads; Cursor A2 S2 contracts; build `N1` in backend-components; A1 batch A2 contract packages; close the stale A1 row; prepare (draft, not applied) the bootstrap file set and `PRIVATE_BY_DECISION` workspace PR text.

## 6. Drills F01-F16 and what needs the Admin runtime

Only F01 (Marketplace held) and F02 (Admin held) have steps (runtime design section 4, probes P1-P17, scoped TEST lease, `deploy.sh --hold`). The programme file lists the sixteen outage and skew drills in one paragraph without numbering beyond that: Marketplace, Admin, Clinic, Nursing, Physiotherapy, Provider Services, Passport, Pay, Messaging, control plane, DB owner, event infrastructure and provider websites down; Admin and product independent release; contract N and N-1 skew.

Prerequisites needing a separate Admin runtime (phase A5, none doable today): F02 and the Admin side of F01 need the `admin` container, `/health/live|ready|service`, typed 503 `owner: admin`, edge flags (AD-7) and the lease (AD-6); every drill that expects "Admin stays up" needs Admin-served readiness and the interim typed 503 (AD-8); Admin and product independent release needs separate artifact identities and a rollback state A/B check (P15a/b); N and N-1 skew needs two published contract versions plus the Admin consumer pinned at N-1; DB owner and event-infrastructure drills need A4 (`kiorly_admin`, class G, not before approvals) and `N1`; Passport, Pay, Provider, Messaging drills need the `SP-04`, `SY-01`, `SZ-0x` read seams (A3b-1, gated by Q2 class F). Marketplace PR 628 (H0c compose guard) gates E2. Each drill records initial and restored artifact identities; a concurrent deploy makes it PARTIAL.

Four statuses: docs BUILT; TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.
