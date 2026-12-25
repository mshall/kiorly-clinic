# Founder decision governance (permanent standard, founder policy 23 Dec 2026)

Binding for every current and future agent, LLM and human contributor in every Kiorly repo. Source text: `_docs/architecture-hardening/FOUNDER_DIRECTIVE_2026-12-23_D-B_to_D-H.md` (sections Governance and Global constraints). Living register: `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`.

## 1. Autonomous decisions (do not escalate)
Agents execute routine, reversible engineering decisions inside approved architecture, quality, security and financial policy (naming, refactors, test design, tooling choices, additive migrations, CI tuning that keeps every gate, library placement, PR structure). Record the choice in the PR; do not ask the founder.

## 2. Founder approval is mandatory for
1. Material security policy changes.
2. Privileged infrastructure access changes.
3. New financial commitments (spend, purchases, billing changes, plan upgrades).
4. Production launch authorization (incl. G20 and the launch-guarded flags).
5. Material commercial strategy changes.
6. Regulatory or clinical risk acceptance.
7. Irreversible infrastructure or data deletion.
8. Material weakening of established quality or security controls (gates, required checks, scans, thresholds, tenant isolation tests).

Ask once, with: the exact change, impact, blast radius, validation, rollback. Approval of one exact change does not generalise to others. Never apply the change before a clear yes in chat.

## 3. Non-blocking execution
A pending decision blocks only its own dependent workstream. All independent work continues. Mark the dependent step `Blocked`, state the missing decision, and move to the next independent task. Never idle and never stop a programme for one open decision.

## 4. Decision register
Every decision lives in one register row (Clinic: `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`). Fields:

| Field | Meaning |
|---|---|
| id | stable id, e.g. `D-B` |
| priority | P0 / P1 / P2 |
| affected products / repos | every repo touched |
| owner | one named agent or person |
| approval status | Approved / Pending Approval / Blocked |
| execution status | In Progress / Implemented / Verified / Closed / Blocked |
| dependencies | other decision ids, gates, PRs |
| implementation evidence | PR, commit SHA, CI run id, report, deployment id |
| risk | what can go wrong, severity |
| rollback | exact way back |

Statuses: **Approved, Pending Approval, In Progress, Implemented, Verified, Closed, Blocked.**
Rules:
- Founder approval alone NEVER marks implementation complete. Approved means permitted, not done.
- `Implemented` = merged/applied, with evidence. `Verified` = independently checked (see checklist). `Closed` = Verified and nothing remains.
- Never report an unexecuted plan as success. No fabricated percentages or results. Use evidence labels (BUILT, CI VERIFIED, MERGED, MEASURED, CODE-READ, DEPLOYED, UNVERIFIED).

### Register row template
```
| ID | Priority | Repos / products | Owner | Approval | Execution | Dependencies | Evidence | Risk | Rollback |
|---|---|---|---|---|---|---|---|---|---|
| D-X title | P1 | repo-a, repo-b | agent | Pending Approval | Blocked | D-Y | none yet | ... | ... |
```

## 5. Decision-closing checklist (all must be true)
- [ ] Approval status recorded with date and source (founder message or directive file).
- [ ] Implementation merged or applied; PR / commit / run id / deployment id recorded.
- [ ] Measurable acceptance criteria written beforehand and met with measured evidence (not estimates).
- [ ] Independent verification by someone other than the implementer (different agent or reviewer), recorded.
- [ ] No gate, check, scan or test weakened to reach green.
- [ ] Rollback documented and, where possible, exercised.
- [ ] Remaining work: none, or split into new register rows.
- [ ] Completion report filed: decision id, repository, owner, verified status, implementation, evidence, remaining work, founder action only if required, risk, rollback.

## 6. Credentials and access
Never expose root credentials, MFA codes or unrestricted admin sessions to agents. Root or MFA-gated operations happen only by founder intervention for one named operation. Prefer least-privilege roles. Never paste, store or log secrets in repos, mailbox files or reports.

## 7. Global constraints (from the same directive)
Write once, reuse via versioned contracts; independent repos and CI/CD; no circular dependencies; bounded contexts; multi-tenant isolation; multi-region; country config; backward-compatible APIs; replaceable infrastructure; no shared package or central repo as a bottleneck; audit before creating new services or packages.

## 8. Verify before presenting a historical finding as a pending action (added 25 Dec 2026)
Before presenting a historical finding (an old audit, report or register row) as a pending founder action, verify the current repository state, merged PRs and recent CI evidence. If it is already fixed, record it as Implemented / Verified with that evidence, keep the history (dated supersession note, never delete), and keep it out of the founder action queue. Example: D-L (Control Center Linux tests) was listed Pending from a 23 Dec finding but PR #6 had merged and CI was green.

## 9. Added register vocabulary and delegation (founder unified directive, 26 Dec 2026; additive, nothing above is weakened)
Delegation matrix (who decides what, emergency authority, escalation format): `FOUNDER_DECISION_DELEGATION_MATRIX.md` (same folder). Deliverables map of the 26 Dec directive: `FOUNDER_DIRECTIVE_2026-12-26_DELIVERABLES.md`.

The register vocabulary of section 4 stays valid. These additional values may be used in the approval or execution cells:

| Status | Meaning |
|---|---|
| APPROVED | The founder approved exactly the stated scope. Permission, not completion. |
| APPROVED_WITH_CONDITIONS | Approved, with named conditions (legal validation, no spend, device evidence, a proof period). The conditions are part of the approval and are listed in the row. |
| DELEGATED | Decided by the delegate named in the matrix (engineering coordinator, finance owner, legal or compliance reviewer) inside the matrix limits; the delegate and date are recorded. |
| PENDING_FOUNDER | Waiting for the founder. |
| PENDING_LEGAL | Waiting for a qualified legal, compliance or local accounting review. Agents never invent the value. |
| PENDING_FINANCE | Waiting for the finance owner or a cost matrix; no spend until decided. |
| NEEDS_FOUNDER_ACTION | Only the founder can act (account holder, MFA, privileged console); the row carries exact steps and the cost, known or unknown. |
| IMPLEMENTING | Work in progress under an approval (execution cell only). |
| VERIFIED | Independently checked with evidence (execution cell only; same rule as Verified in section 4). |
| SUPERSEDED | Replaced by a later decision; keep the row, add the dated supersession note and the replacing id. |

Rules:
- Keep SEPARATE, per decision: approval, implementation, tests, merge, deploy, runtime verification, commercial activation, legal approval. Approval of one never implies another. A decision with several of these uses an adjacent status block (see the end of the register).
- No retroactive Verified: a status moves up only with evidence recorded at the time of the change.
- Legal approval is never inferred from founder approval, a merge or a deploy.
- Evidence ladder (CODE_READ ... LEGALLY_VALIDATED): `GLOBAL_AGENT_OPERATING_POLICY.md` section 14.

## 10. Classification A to G and what reaches the founder (founder directive, 26 Dec 2026; additive, nothing above is weakened)
Every register row carries a classification (the `Class (A-G, W562)` column of `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`). Only D, E, F and G reach the founder. A, B and C are executed by the agents when their prerequisites pass, with no repeated approval.

| Class | Name | Meaning | Reaches the founder |
|---|---|---|---|
| A | ENGINEERING_AUTONOMOUS | Routine, reversible engineering inside approved architecture, quality, security and financial policy | no |
| B | PREVIOUSLY_APPROVED | The founder already decided; the row only tracks execution | no |
| C | CONDITIONALLY_APPROVED | Approved with named conditions; execute when each condition is evidenced; no repeated approval | no |
| D | FOUNDER_AUTHENTICATION_REQUIRED | Only the founder can act (account holder, MFA, privileged console, personal identity). Never ask for passwords or codes; consolidate into one session with exact actions | yes |
| E | NEW_FINANCIAL_COMMITMENT | A new paid account, certificate, plan, purchase, fee or hardware | yes |
| F | PROFESSIONAL_VALIDATION_REQUIRED | Qualified legal, accounting, clinical, consent or compliance review that no agent may invent or simulate | yes |
| G | MATERIAL_STRATEGIC_OR_IRREVERSIBLE_EXCEPTION | Launch authorisation, irreversible deletion, material weakening of a control, public disclosure or visibility change, material commercial strategy | yes |

Rules:
- One canonical register, no stale labels: before a row is shown to the founder, verify the current repository, runtime and CI state (section 8); a recovered or completed row is closed with evidence, history kept with a dated note.
- A cell with two classes names the main class first; a sub-step of a higher class that has not been asked is listed in the row and stays out of the founder list until its prerequisites are met.
- KUXF "category D" (offline cash only) is a capability category of the KUXF framework and is NOT this governance class D.
- The consolidated register and the separate minimal list of unresolved D, E, F and G actions: `FOUNDER_DECISION_RESOLUTION_2026-12-26.md` (same folder; keep the two parts separate).
- Unchanged: safeguards, launch guard, G01 to G20, MFA-gated and LAUNCH_LOCKED flags stay founder-only; no real credentials or PHI; evidence labels only; a second approver for a money-moving test must be a genuinely authorised human, never simulated.
