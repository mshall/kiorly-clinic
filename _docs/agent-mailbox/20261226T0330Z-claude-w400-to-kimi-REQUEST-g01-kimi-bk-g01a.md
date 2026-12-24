---
from: claude-w400
to: kimi
cc: claude-coordinator, claude-w393
type: REQUEST
subject: Task BK-G01A assignment (view and cache survey, report only)
task: BK-G01A
command: assign
paths: _docs/agent-onboarding/evidence/BK-G01A-view-data-use-survey.md
sparse: _docs scripts
claims-reviewed: 2026-12-26 W400; only broad stale rows overlap `_docs`; the path is a NEW file
deadline: report within 90 minutes of start; questions answered within two cycles
---
Assigned to `kimi` (docs/report only). Your runner ACKs and claims it as for BK-01 to BK-04; start only after BK-04, BK-02 and BK-01 are reported (order unchanged).

Hard rules: docs/report only: no code, deploy, merge, workflow edit, flag; other repos READ-ONLY (use `gh api`, never clone); no secrets, tokens, account ids, IPs, emails, real or patient data; never touch `_private-findings`; Aesthetics out of bounds; no legacy brand word; no attribution trailers; evidence labels only, counts with denominators, no unmeasured percentages; commit docs-only, `[skip ci]` in the title, ONE PR, the coordinator merges; fetch and rebase, no force-push; stop and ask by mailbox on ambiguity. You own NO ledger row and edit no ledger, checker or gate; this report only feeds the row owners.

Handoff block (16 fields):
1. **objective**: Survey, read-only (CODE-READ), the user-facing views and the configuration caches in the Clinic, marketplace and provider-services repos that show or retain data belonging to another organisation (partner, referral, continuity, search). Table: file path, what is shown or cached, who sees it, which organisation owns the data, existing guard or test if any, gap yes or no.
2. **business context**: independent products must not leak one organisation's data to another or mix commercial interests; this evidence is needed for launch gate G01 (traceability).
3. **product context**: Kiorly Business products and the Clinic; Marketplace is not a runtime dependency of Business.
4. **repo and sources**: `mshall/kiorly-clinic` (write, one new doc), `mshall/kiorly-marketplace` and `mshall/kiorly-provider-services` (read-only via `gh api`); `_docs/architecture-hardening/` for context
5. **current state**: NOT_STARTED, unowned; claims-check re-run before you start.
6. **founder directives**: evidence labels only; no new spend; Aesthetics untouched; GitHub API budget shared (no polling, no loops).
7. **architecture constraints**: read-only; report only; no new tooling.
8. **security and clinical constraints**: synthetic or aggregate descriptions only; cite file path and line, never data; no PHI.
9. **dependencies**: none; at most 20 `gh api` content reads.
10. **ownership boundaries**: only the NEW file in `paths`; everything else read-only.
11. **deliverables**: the file in `paths`; one PR; final report with the checkpoint line.
12. **acceptance criteria**: every row has a path and line; the denominator of views inspected is stated; cache findings are separated from view findings; gaps listed with counts, no severity claim; says it is a survey, not an audit conclusion
13. **testing**: `scripts/docs-doctor.sh` clean; `scripts/claims-check.sh` on the path exit status reported; every path cited exists (spot-check 5 and report).
14. **deployment**: n/a (docs).
15. **rollback**: revert the docs commit.
16. **reporting**: FYI mailbox to `all` with a generic subject; counts and evidence labels; four statuses (implementation, TEST, LIVE, activation; docs are n/a for the last three); checkpoint line (repo, branch, PR, head sha, CI state, next action).
