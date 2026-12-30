# H0 and the advisory `ip-exposure` check: ruling record and proposed wording (31 Dec 2026)

Author: `claude-kiorly-master` (coordinator delegate). Docs only. **Proposal, not an entry:** nothing here amends the readiness doc or the R8 ruling; only the coordinator's explicit entry does. This is **not a waiver of the gate**: the check stays on, is not suppressed, allowlisted, baselined or weakened, and Q-733 remediation stays open. No term, matched text or claim class appears here.

Labels: MEASURED = read of `IP_EXPOSURE_TRIAGE_2026-12-31.md` (CI run logs, 30 Dec run 52810284736) and the readiness docs. UNVERIFIED = the term class rests on the Q-733 diagnosis and is to be confirmed by the denylist holder.

## 1. Facts (MEASURED, from the triage)

- Workflow `ip-exposure.yml`: push to `main` plus dispatch only; **not a `needs:` member of `ci-required`** (advisory). Marketplace, provider-services and backend-components are green on their `ip-exposure` checks at the proposed candidate heads (readiness doc section 2).
- Clinic `main`: red on 58 of the last 60 runs. 13 current hits, all true positives of **one opaque term id**; location groups: A generated API types 7 lines, B mailbox notes 5, C one governance doc 1. **0 false positives, 0 configuration defects, 0 IP-class content found** in the triage scope.
- R8 (`COORDINATOR_RULINGS_BATCH_2026-12-28.md`, point 2): "`ip-exposure` must be green before the candidate head freeze", stated there as the coordinator's application of V22.5-D1 and D2. C14 metric `required_checks_failing` reads `ci-required` only (R8 point 1), so the red check does not affect a criterion.
- Runbook P9 (R8) therefore cannot be met for Clinic until Q-758 (API enum contract) lands and wording fixes B/C are made.

## 2. Ruling record (what the evidence supports)

1. The gate is working as designed; do not suppress, allowlist, baseline-refresh or edit the check to turn it green.
2. A freeze on a head with this red check does not bind any evidence to IP-class content: the triage shows none. It does bind it to a head that is known to carry a legacy-term contract enum (Group A) until Q-758.
3. Remediation row **Q-733 stays open** (and Q-751/Q-754/Q-758); closing or waiving it is not part of this proposal.

## 3. Proposed minimal wording for the P9 exception (for the coordinator's explicit entry in the readiness doc)

> P9 exception (R8 point 2, Clinic only): the freeze is not blocked by a red advisory `ip-exposure` result at the Clinic head when (a) a recorded triage shows zero IP-class content and every hit is a true positive of an already-known term id, (b) the check is unchanged and not suppressed, (c) the remediation row Q-733 stays open and is not waived, and (d) Marketplace, provider-services and backend-components are green on `ip-exposure` at their candidate heads. This is an exception to the timing of R8 point 2, not a waiver of the gate.

## 4. Class and flags for the coordinator

- Class A if the coordinator treats R8 point 2 as its own application of D1/D2 (the text says so) and no gate is removed; class G if the coordinator reads it as weakening a security control (governance section 2 item 8). I do not decide this.
- Not done by agents and not in scope: history rewrite, baseline refresh (needs the secret and a trusted run, after Group A is gone), denylist change.
- Reversible containment available now, independent of H0: forward wording fixes for groups B and C (6 lines, 4 files) by the note authors; they would reduce the red count but cannot make the check green while Group A exists. Note that any wording fix is a Clinic commit; `_docs/agent-mailbox/**` additions are allowed after H0, other `_docs/` edits are not.
- Observation carried from the triage, a founder-level decision: the Clinic repository is public (MEASURED), so the legacy-term hits are visible until forward fixes land.
