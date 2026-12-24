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
