# 06 Engineering standards

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: Standards that apply to every change. Short checklist; depth in the sources.
- Sources (path@last-commit SHA): `AGENTS.md`@033a2de4; `_docs/LLM_HANDOFF.md`@7538edac; `_docs/kuxf/README.md`@123cd60c; `_docs/governance/KIORLY_GLOBAL_EXPERIENCE_STANDARD.md`@033a2de4
- Status: Approved standards. Enforcement by CI gates exists for some and not for others; do not assume a rule is machine-enforced.
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


## Before you write code
1. Search the capability registry (`_docs/kuxf/CAPABILITY_REGISTRY.md`) and both component repos. Exists: reuse. Should exist: add it there (additive, extension points, semver), then consume it.
2. Inspect the real code first. Treat any doc (including this folder) as a lead; flag outdated assumptions in your report.
3. Claim paths (`16`).

## While you write
- Conventional Commits; scoped commits linked to a task id; end with the attribution line your session provides.
- Evidence-first, red-first tests for defects; no weakened assertions, no skipped required checks, no lowered ratchets, no naming exceptions.
- Migrations: unique timestamp prefix per agent, additive and backward compatible, never edit an applied migration.
- Generated files (OpenAPI export, naming and flag inventories, route inventory, lockfiles, Prisma client): never hand-merge; merge `origin/main`, regenerate with the repo script.
- Four languages (ar, en, fr, es); no hardcoded strings; RTL preserved; clinical left/right and imaging never mirrored; Latin digits per the shared formatting contract; no silent untranslated fallback in clinical, financial, legal or onboarding flows.
- Accessibility (WCAG 2.2 AA target) and measured performance budgets for new screens; trivial UI changes reuse existing components only.
- No duplicated shared implementation, no circular dependency, no new paid service, no new repo, no hidden deploy coupling.
- No clinical decision automation: no AI auto-signing, auto-prescribing or autonomous clearance; voice only after verified data handling and always human-confirmed.

## Status vocabulary
PLANNED, BUILT, FIXTURE_TESTED, SIMULATED, LOCAL_E2E_TESTED, DEPLOYED, SIGNED_IN_VERIFIED, ENABLED, UNVERIFIED, BLOCKED, NOT_APPLICABLE, plus MEASURED and CODE-READ for how a fact was obtained. "Built" is not "deployed"; "deployed" is not "enabled". No percentages without a measured denominator.

## Review
Significant changes get review by a different agent system where capacity allows (implementer and reviewer should differ); review reads the actual diff, tests and contracts, risk-based depth. Do not self-approve high-risk changes (money, identity, migrations, clinical, security).
