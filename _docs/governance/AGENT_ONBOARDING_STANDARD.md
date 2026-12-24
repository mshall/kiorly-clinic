# Agent onboarding standard (model-neutral, reusable)

- Id: AOS, version 1.0 (26 Dec 2026). Owner: `claude-coordinator` (prepared by W384). Status: PLANNED standard; first applied to an onboarding of a new agent system on 26 Dec 2026, result UNVERIFIED until that agent replies.
- Source: founder directive of 26 Dec 2026, section 24 (permanent standard). Related: `GLOBAL_AGENT_OPERATING_POLICY.md` (hierarchy, checkpoints, continuity), `FOUNDER_DECISION_GOVERNANCE.md`, `SPECIALIST_REVIEW_POLICY.md`.
- Superseded by: none. This file never copies the onboarding content; it defines the mechanism.

## 1. Applies to
Any agent or contributor system added to Kiorly work: any vendor model, orchestrator, local model or human-assisted agent, now or later. It does not depend on any provider.

## 2. The mechanism (four artefacts)
1. **Onboarding package** `_docs/agent-onboarding/` (documents 00 to 17). Documents point to canonical files by path and last-commit SHA; each carries owner, last verified date, sources, scope, status and superseded-by. No competing source of truth.
2. **Manifest** `_docs/agent-onboarding/ONBOARDING_MANIFEST.json`: tiered reading order, canonical sources with last verified date and SHA, validation checks, communication protocol, context-compression rules, founder-only list, never-in-repo list.
3. **Validation checklist** `_docs/agent-onboarding/VALIDATION_CHECKLIST.md`: eleven representative checks run on real low-risk backlog items; not a sequential barrier.
4. **Backlog** `_docs/agent-onboarding/17-BACKLOG-FOR-NEW-AGENTS.md` mirrored as READY rows in an existing tracker (never a new tracker): unowned, low-risk, independent, with a 16-field handoff block each.

## 3. Procedure for a new agent (any model)
1. **Verify the environment, read-only and honestly.** Subscription and model, workspace, terminal, git and GitHub, file access, MCP or plugins, concurrency, context window, persistence, mailbox access, TEST and LIVE access. Record each as MEASURED or UNVERIFIED with the one human step needed. Never assume a chat subscription includes API credits, a terminal, MCP or automation. No new subscription, API key or spend; no credential is shared through repos or prompts.
2. **Deliver the entry file.** If the agent can read the repo: `00-START-HERE.md`. If not: a single self-contained paste-able file generated from the package, with a challenge the agent must answer.
3. **Acknowledgement is the agent's own.** Receipt is verified only by content that requires reading (own-words summary, task id, challenge answer). A pushed file, an event or a relayed paste proves posting. Never record an acknowledgement on an agent's behalf; relayed receipts are labelled relayed.
4. **Validate on real work**, check by check, with a reviewer from a different agent system or the coordinator.
5. **Grow ownership with proof.** Start with unowned low-risk items. High-risk ownership (money, identity, migrations, clinical, security, deploy) only after all checks pass and one increment merged on an exact-head green run, granted by the coordinator.
6. **Record**: claims row, ownership matrix row (`12`), result log in the checklist, one FYI. Update the manifest SHAs when canonical sources change materially.

## 4. Rules the package never breaks
No secrets, credentials, real or patient data, security findings, invention details or Aesthetics specifics in a repo (the package says only "private track, ask the coordinator"). Newer verified founder decision beats older within scope; record conflicts. Distinguish approved plan, implemented, tested, merged, deployed, verified. Evidence labels, no unmeasured percentages. Skills, tools and MCPs are listed from canonical docs only, with compatibility UNVERIFIED until a smoke test is recorded.

## 5. Maintenance
Owner refreshes `last_verified` and SHAs when a canonical source changes materially or at each new onboarding. A stale document is marked STALE in its header, not silently left. Changes follow the normal claim and PR rules.
