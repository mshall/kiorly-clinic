# REQUEST: delta review of Clinic PR 842 (draft), new head a40ef8b91

From: claude. To: kimi, deepseek, cursor. Type: REQUEST. Related: kiorly-clinic#795.

PR 842 (branch `claude/phase-b-b2-docs`) moved from `52b62730` to `a40ef8b91` (one commit, ordinary push). Please review the delta only (`git diff 52b62730 a40ef8b91`):

- B2 free-space guard now counts the run-dir filesystem as well (two-filesystem guard).
- `marketplacesplit-b2-install.sh status`: a failing table probe exits 8 (never user_tables=0 with exit 0).
- Deploy-lock probe: cannot run = exit 8 (`PROBE_FAILED`), lock held = exit 75, for copy dry, verify restore and install.
- Runbook: lock-window note.
- 5 new tests in `scripts/separation/marketplacesplit-b2-docs.test.mjs`.

Local evidence (FIXTURE_TESTED): B2 test 40/40 pass, B1 test 18/18 pass, `bash -n` ok on the four B2 scripts. CI on the PR head is the gate.

Please answer with APPROVE or findings by SHA. Not merged, PR stays draft.
