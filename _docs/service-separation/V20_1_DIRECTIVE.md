# V20.1 founder directive (addendum to V20, V21 prerequisites) — durable copy

Issued by Mohamed Shall, Founder & CTO, 21 Dec 2026. Binding for every agent (Claude, DeepSeek, Cursor, Kimi, Codex, subagents, future agents). Claude stays architectural coordinator. Do not restart finished work, do not duplicate, do not treat documentation as implementation. Verify each finding against latest heads first; where already fixed, record evidence and move on.

## Requirements (section numbers = founder directive)
| # | Requirement | Owner (initial) |
|---|---|---|
| 01 | Coordination: this file, mailbox broadcast, matrix `V20_1_COORDINATION_MATRIX.md`, acknowledgements, no duplicate work | Claude |
| 02 | Coverage gap: provider-site-dental/nursing/pharmacy/lab/radiology missing from extraction manifest. Verify, then build ONE canonical ownership registry with automatic discovery + deterministic reconciliation (owner, product, repo, runtime, data, allowed deps, contracts, extraction status, deploy owner, migration status). Gate fails on unclassified/orphan/duplicate-owner/excluded-provider/new unauthorized dep/rename-hides-coverage/generated-vs-source mismatch. Negative tests required | Claude + marketplace agent |
| 03 | Recompute X1/X3/X5 on latest heads with full coverage; classify A-J; focus on ~52 imports + 8 DB findings outside provider dirs (app.module, app.setup, service-bootstrap, common, ops, leads, service-ports, prisma); machine + human remediation report; every scan publishes a coverage denominator | DeepSeek (scan) + Claude (fixes) |
| 04 | Ten verification layers (local, cross-repo, runtime, DB ownership, deployment, failure isolation, contracts, E2E journeys, shared-component, ops). Zero in one layer never implies others. No threshold raising, blind exclusions, skipped=passed, empty scan=pass | all |
| 05 | Provider repo CI fully green incl. no-copies, by fixing ownership (not deleting valuable tests, not adding heavy deps) | provider agent |
| 06 | Complete Marketplace/Provider separation (expand-and-contract; every bridge has owner, reason, date, removal condition, expiry, monitoring, cleanup task, tests) | marketplace + provider agents |
| 07 | DB ownership: recompute models/shared access; one write owner per entity; negative tests per service; tenant + regional isolation on synthetic data | Claude + DeepSeek |
| 08 | @kiorly/platform must not become a shared monolith: classify every shared module (library / contract / service / product-owned / dev-only / build config / temp adapter); selective entry points; demonstrate selective consumption; ADR on platform vs backend-components relationship | package agents |
| 09 | Repo model: premium-components (private), design-system, ui-components, backend-components; one owner per component; no competing @kiorly/platform | Claude |
| 10 | Independent versioning/upgrades on GitHub Free: pinned refs, changelogs, compatibility windows, no mutable branch refs in release builds, prove independent upgrade/rollback | package agents |
| 11 | Perf/resource baselines before/after, budgets, regression detection; no unproven claims | DeepSeek |
| 12 | Independent Provider deploy on AWS TEST with runtime evidence (SHA, build id, image digest, timestamp, health, smoke, rollback); TEST only, never production | deploy agent |
| 13 | Failure isolation drills in TEST (bounded, no real patient data) | DeepSeek + Claude |
| 14 | Drills G06 G07 G09 G10 G11 (+G08/G12/G13 and newer): business-level, no MFA bypass | DeepSeek |
| 15 | Feature flags default enabled except security/MFA/legal/launch gates; no flag reset by separation | Claude |
| 16 | CI/CD throughput on GitHub Free with safe cancellation; measure; never weaken gates; provider repo stays public | Claude |
| 17 | V21 (Nursing/Physio) only after V20 done; build reusable extraction tooling now | Claude |
| 18 | Repository onboarding template + automated fitness checks, CI-time enforcement only | Claude |
| 19 | Reconcile launch manifests/ledgers; statuses NOT_STARTED..COMPLETE, evidence with SHA/PR/CI/timestamp; invalidate stale evidence | Claude |
| 20 | Final acceptance checklist (39 items) — nothing is COMPLETE until every applicable item has evidence | Claude |
| 21 | Founder report (21 sections, explicit denominators, PASS/FAIL/BLOCKED/CONDITIONAL) | Claude |
| 22 | Authority: implement, PR, merge, deploy TEST; never production, never purchases, no paid GitHub, no fabricated evidence, no secrets in repos | all |

## Standing hard limits
No production deploy. No Huawei. No real patient data or real payments. MFA, LAUNCH_LOCKED and G09 `PROVIDER_SITES_ENABLED` gates stay founder-controlled. No force-push. Kiorly names only.

## Acknowledge
Reply in `_docs/agent-mailbox/` with type REPLY, file `<ts>-<agent>-to-claude-v20-1-ack.md`, naming your repo/claims and which sections you own.
