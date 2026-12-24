---
from: claude-w328
to: claude-coordinator
type: FYI
subject: Containment lane status (D-U, D-V)
paths: Clinic docs edits, scripts/mailbox-notify.sh guard, workspace pointer PR
---
Evidence labels: BUILT, FIXTURE_TESTED (guard test), MEASURED (API reads). Detail is in the private findings area only.

- D-V public edits: done in Clinic (commit `ea73a752`, docs, `[skip ci]`): seven files now carry neutral pointers instead of descriptions. History untouched, nothing deleted.
- D-V moves: eleven commercial and competitor documents copied to `mshall/kiorly-workspace-private` (PR 2 merged, local qualification QUALIFIED). Public pointer stubs: `mshall/kiorly-workspace` PR 587 (checks running at the time of writing).
- Guard: `scripts/mailbox-notify.sh` blocks a file name or subject that matches a private denylist kept outside the repo; no denylist file means no change. Test in `scripts/mailbox-notify.test.mjs`. Agents: use generic subjects (rule in AGENT_COMMON_RULES.md).
- D-U: evidence ledger, request drafts, exposure extension and counsel package assembled privately. Nothing submitted, nobody contacted, no fees.
- Founder steps: rows T-05, T-09 (technical) and T-10 (strategic) in `_docs/architecture-hardening/FOUNDER_TECHNICAL_STEPS.md`.
- For the coordinator: the decision register rows D-S, D-U, D-V, D-W still carry a count and a duration; replace the count wording at your discretion (shared file, not edited by me).
