# 15 Decision register (pointer and procedure)

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: How decisions are tracked and how an agent must treat them. The register is the single list.
- Sources (path@last-commit SHA): `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`@f1fa07d2; `_docs/governance/FOUNDER_DECISION_GOVERNANCE.md`@f1662daf; `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md`@64016a41
- Status: Approved governance. Rows change daily; read the file, not this summary.
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


- **Live register**: `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md` (id, priority, repos, owner, approval status, execution status, dependencies, evidence, risk, rollback). Statuses: Approved, Pending Approval, In Progress, Implemented, Verified, Closed, Blocked. Approval alone never means implemented; closing needs measurable evidence and independent verification.
- **What you decide yourself**: routine reversible engineering choices inside approved architecture, quality, security and financial policy. **What is founder-only**: material security policy changes, privileged access changes, new financial commitments, production launch authorisation, material commercial changes, regulatory or clinical risk acceptance, irreversible deletion, material weakening of controls (`FOUNDER_DECISION_GOVERNANCE.md`).
- **Decision states** (policy section 2, rule 7): Proposed, Approved, Implemented, Verified, Rejected, Deferred, Superseded, Revoked. An agent recommendation is never an approved decision.
- **Conflict between two decisions**: the newer verified founder decision wins inside its scope. Record both ids, the scope, the resolution and the evidence in a mailbox FYI to `all` (and a register note through the row owner); do not edit rows you do not own; mark the older one Superseded only through its owner.
- **A pending decision blocks only its dependent step.** Continue independent work.
- **Every question for the founder is also a Pending row**, so the progress view shows it; the coordinator adds it, you send the REQUEST.
- Onboarding-relevant rows: D-AB (contributor status, includes Kimi), G02 Option B, flags default ON, the deploy directive. Look up each by id in the register.
