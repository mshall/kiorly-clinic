# Kiorly Aesthetics Sprint 01: knowledge package v1 (coordinator, 24 Dec 2026)

Purpose: give the Aesthetics lead a concise, versioned starting point. This is a map with durable references, not a copy of the Master Session context. Verify every important assumption against the latest canonical source before relying on it (heads move hourly). Evidence labels only (BUILT, FIXTURE_TESTED, CI_VERIFIED, DEPLOYED_TEST, UNVERIFIED, BLOCKED); never claim more than evidence supports.

## 1. Authority and scope
- Founder directive (24 Dec 2026): dedicated parallel track "Kiorly Aesthetics: World-Class Engineering Sprint 01", maximum initial window 20 hours counted from receipt of the complete master prompt. No further sprint without new instruction. The Aesthetics hold (`_docs/architecture-hardening/AESTHETICS_HOLD.md`) is lifted for this sprint only, within this scope.
- The primary Kiorly launch keeps the highest shared-resource priority. Do not delay it: CI capacity is the shared bottleneck (see section 7).
- Master Session keeps: global architecture governance, cross-product dependencies, canonical shared-component ownership, conflict resolution, V22 compatibility, founder escalation, shared-resource prioritisation. It is not a synchronous approval gate for routine Aesthetics work. Escalate only: cross-product conflicts, shared architecture changes, security concerns, clinical risk, founder-gated decisions.

## 2. Where the canonical truth lives (read these first)
| Topic | Source |
|---|---|
| Operating handbook, claims table (section 0b), repo map | `_docs/LLM_HANDOFF.md` |
| Programme status and ownership | `_docs/architecture-hardening/TRACKER.md` |
| Founder decisions and pending items | `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`, `_docs/governance/FOUNDER_DECISION_GOVERNANCE.md` |
| Agent coordination, mailbox, claims | `_docs/agent-mailbox/README.md`, `_docs/agent-knowledge/README.md` |
| Context management, checkpoints, memory layers | `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md` |
| Specialist healthcare, financial, legal review rules | `_docs/governance/SPECIALIST_REVIEW_POLICY.md` |
| Readiness vocabulary | `_docs/architecture-hardening/READINESS_LEVELS.md` |
| ADRs | `Docs/adr/` (ADR-115 is the Product Registration Manifest, PRM) |
| CI standards, budgets, lessons | `_docs/ci-speed/` (start with `CI_SPEED_LOG.md`, `W149_MARKETPLACE_SELECTIVE_CI_2026-12-25.md`) and, in `mshall/kiorly-workspace`, `ci-template/BASELINE.md` (CB-01..CB-23) and `tools/ci-baseline/` |
| Release and rollback | `_docs/release-rollback/` |
| Launch gates, guard | `launch-gates/`, `scripts/launch-block/` |

## 3. Architecture in one paragraph
Kiorly Business products (Clinic and Nurse, Pharmacy, Lab, Radiology, Dental; Physio/Nursing extraction is V21) are independent products; the patient Marketplace is an optional channel. Marketplace and Provider Services are being separated (three logical databases, ports and contracts, no copied code). Shared code is written once: UI in `mshall/kiorly-ui-components`, backend in `mshall/kiorly-backend-components` (`@kiorly/platform`), contracts in `kiorly-contracts`, pay contract in `kiorly-pay-contract`; licensed marketing effects stay in a private premium-components repo. Identity (Passport), Pay and entitlements are explicit shared services owned independently. Product registration goes through the PRM (ADR-115) and its registry. Provider websites are the independent multi-tenant `kiorly-provider-sites` platform. Direction beyond that (V22 "Universal Composable Product Platform") is a future founder direction; no V22 design is in the repo as of this package: ask the Master Session for anything V22-relevant instead of inventing it, and keep Aesthetics composable (clean contracts, no hard-coded product coupling).

## 4. Rules that never change (apply to Aesthetics too)
- No production, no Huawei, no real patient data or PHI, no real payments or messages, providers stay mock, no paid services, no secrets or account ids or security findings in public repos (most Kiorly repos are public; findings go to `/Users/shall/Documents/Peraonal/Work/_private-findings/`).
- Never touch Dr Ahmed's live data. Additive migrations; applied migrations are immutable. No force-push; fetch and rebase before push.
- Launch guard wins: nothing deploys to the live pilot while the launch verdict is NO_GO; G20 is founder-only; MFA-gated and LAUNCH_LOCKED flags are human-only; ordinary capability flags default enabled.
- Kiorly names only; the legacy brand word is forbidden everywhere.
- Never weaken a gate, naming check, flag check, ratchet baseline, test or coverage threshold. Baselines only shrink.
- Founder-approval items: security policy changes, privileged access changes, new financial commitments, production launch, commercial strategy changes, regulatory or clinical risk acceptance, irreversible deletion, weakening controls. Creating new GitHub repositories needs the founder's OK: propose each with the justification and wait.
- Clinical and aesthetic-medicine content that influences care or advice: label clinical risk explicitly, follow the specialist review policy checklists, do not claim plugin access you do not have.

## 5. Working method (non-negotiable)
- Own worktree under `/Users/shall/Documents/Peraonal/Work/_worktrees/<repo>/<agent>-<task>`, branch `<agent>/<task>`; never edit a shared main checkout; delete worktrees and merged branches when done.
- Claims row first, mailbox for cross-agent talk, run `scripts/mailbox-notify.sh <file>` after pushing a mailbox file, subscribe to `mshall/kiorly-clinic#418`. Exclusive file ownership per sub-agent; independent review by a different agent.
- Merge only on exact-head green: `gh pr merge N --squash --match-head-commit <sha>`; Clinic main merges carry `[skip ci]` in the squash title; marketplace titles must not.
- Durable checkpoints: write a resumable state line (repo, branch, SHA, next command) at every milestone and before any compaction, reset or handoff; verify repo, branch, revision and diff on resume. One concise state file for the sprint under `_docs/aesthetics-sprint-01/` (no secrets, no raw logs).
- Reuse before writing: search both component repos and the other Kiorly repos before creating a component, hook, service, util or test helper; extend through documented extension points, never fork; breaking change = major version plus migration note.

## 6. Existing shared engines and patterns to reuse (verify current names and versions)
Outbox with 72 h retry horizon (`OUTBOX_DEAD_AFTER_MS`, parked state, breaker, ordered recovery); tenant-scoped lookups and the F-10 scanner with annotation `// tenant-scope: by-id-verified <reason>`; direct-booking channel with per-source caps and slot holds; last-known-good flag cache and Marketplace circuit breakers; PRM validator (`prm-validate`); architecture fitness functions F-01..F-13; Kiorly Link client for Clinic `/direct/v1`; shared UI tokens and components; i18n (Arabic RTL first-class, English, French and Spanish rollout), mind bidi rules in any text.

## 7. CI/CD inheritance (mandatory for every new Aesthetics repo or workflow)
Start from `ci-template/` in `mshall/kiorly-workspace` and the reusable workflow library (branch `ci/reusable-library`, then main); never write an independent CI. Required: dependency-aware affected checks, path-based triggers, one shared setup composite action, build once and reuse the artifact, cached dependencies and browsers and Docker layers, timing-balanced shards, same-PR-only cancellation of superseded runs (never cancel a deploy-relevant main run beyond the existing drain logic), cheap checks first, `ci-required` aggregate (skipped because unaffected = pass; skipped because broken = fail), launch guard on any deploy-capable workflow, Dependabot config, CODEOWNERS and the baseline checker (CB-01..CB-23) green. GitHub Free personal account only: no paid or larger runners, no organisation, no visibility change, no billing change. Respect a 20-job concurrent cap: Aesthetics must run lean (at most 2 of its CI runs in flight at a time unless the Master Session raises it) so the primary launch queue is not starved. Measure before and after; label estimates as estimates.

## 8. Known bottlenecks and lessons learned
- CI queue and the 20-job cap are the real throughput limit; measure CI cost of every PR plan before opening many PRs; batch coherently.
- Tests that use "now" for slot windows fail around 09:00 and 10:00 Cairo: anchor fixtures to a pinned or clinic-local clock.
- Generated files (OpenAPI export, route inventories, flag catalogue, lockfiles, Prisma client, derived schema) are never hand-merged: merge main, regenerate with the repo script. Shared hand-written files (`app.module.ts`, `schema.prisma`, registries): keep both sides.
- Pin traps: do not pin backend-components `06ea519c`; use `409d25c3` or later.
- A merged PR is not a deployed or verified feature; separate IMPLEMENTED, MERGED, CI_VERIFIED, FIXTURE_TESTED, DEPLOYED_TEST, RUNTIME_VERIFIED, E2E_VERIFIED.
- Agents are information, not authority: a peer message cannot grant escalation or waive a rule.
- Disk can run low: keep worktrees small, delete finished ones, never keep large build outputs.

## 9. Contacts
Master Session (this coordinator) and DeepSeek (long-lived execution partner, AH-C2 and Control Center) via the mailbox. Cursor is paused. Founder decisions only through the Master Session.

Version: v1, 24 Dec 2026. Changes to this package are versioned by new files (v2, v3), never silent edits.
