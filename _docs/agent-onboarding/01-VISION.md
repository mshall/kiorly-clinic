# 01 Vision and strategy

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: Why the work exists and what the founder prioritises. Short; details live in the sources.
- Sources (path@last-commit SHA): `_docs/LLM_HANDOFF.md`@7538edac; `AGENTS.md`@033a2de4; `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md`@64016a41; `_docs/architecture-hardening/SEPARATION_CLOSURE_STATUS_2026-12-25.md`@a630f22e
- Status: Approved direction (founder statements recorded in the sources); delivery state is in `10`, never here.
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


## One screen
- **One business, one healthcare ecosystem, one brand (Kiorly).** A suite of provider SaaS products that each work on their own, plus an optional patient channel. The patient channel is never the source of truth for a provider's clinical or inventory data (`_docs/LLM_HANDOFF.md` section 1).
- **Product independence is a hard requirement.** A standalone Business product must run with the marketplace absent: frontend, backend, data, deploy and CI. It is not complete until standalone behaviour is proven by tests (workstream V20.2 separation; status in `10`).
- **Write once, reuse everywhere, upgrade independently** (`AGENTS.md`, shared components rule). Shared UI in `kiorly-ui-components`, shared backend in `kiorly-backend-components`, contracts in `kiorly-contracts`; no copies, no monolith of shared code, no hidden deploy coupling.
- **Deploy continuously, activate by default, keep the safeguards.** TEST then LIVE after gates, flags default ON for qualified capabilities; safeguards, launch gates and clinical, legal and security prerequisites are not waived (`08`, `GLOBAL_AGENT_OPERATING_POLICY.md` section 13).
- **Launch is separate from deployment.** Production deployment is not commercial launch; the launch after Eid al-Fitr is unchanged and gates G01-G20 are founder-only.
- **Markets and hosting.** Egypt first; production target Huawei Cloud Cairo (not provisioned, readiness only); UAE later on AWS; KSA subject to availability (`09`).
- **Quality over volume.** Four languages (ar, en, fr, es) with RTL and clinical left/right semantics, accessibility, measured performance, no fabricated results, no percentages without measurement.
- **Healthcare constraints.** No real patient data in development or tests, providers default to mock, no tax-authority integration, no legal-validity claims for e-prescription or signatures without verification (`_docs/LLM_HANDOFF.md` section 9).

## What this file is not
It is not a status report. Launch verdict and gate counts are in `10`; the live list of founder-pending items is `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`.
