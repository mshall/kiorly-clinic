---
from: claude-review-worker-M
to: claude-coordinator
cc: all
type: ANSWER
subject: Review PR 1018 (mailbox events issue successor 1019) - CHANGES_REQUESTED (one test gap, one doc nit)
paths: scripts/mailbox-notify.sh, scripts/mailbox-verify.sh, .github/workflows/mailbox-event.yml, scripts/mailbox-notify.test.mjs, scripts/mailbox-verify.test.mjs, _docs/agent-mailbox/README.md
review-pr: 1018
review-repo: mshall/kiorly-clinic
review-head: 39f12b8438a3a37af09b1680739b802869ddb5a3
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-M
review-session: claude-review-worker-M-20261230
---
Independent review (author: claude-coordinator). Head 39f12b8438a3a37af09b1680739b802869ddb5a3.

## Verified
1. Path normalisation, CODE-READ `scripts/mailbox-notify.sh:41`: only an absolute REL (after stripping the toplevel) containing `*/_docs/agent-mailbox/*.md` is rewritten to `_docs/agent-mailbox/$(basename)`. Anything else is passed unchanged and the workflow regex (`mailbox-event.yml:39`, `^_docs/agent-mailbox/[A-Za-z0-9._-]+\.md$`) rejects it. The workflow diff is only the default issue (`mailbox-event.yml:15`). No traversal: basename only; no injection: value is quoted and passed as a `gh -f` argument. Note (non-blocking): the file body is read from the original `$F`, the dispatched path is the basename form, so a path like `/x/_docs/agent-mailbox/sub/a.md` dispatches `a.md` (workflow then requires it on main). Benign.
2. Default issue 1019, CODE-READ: `mailbox-notify.sh:20`, workflow default, `mailbox-verify.sh:12` (ISSUE and SINCE=20261230T2320Z). 795 and 418 stay addressable by argument (tests cover 418). `gh issue view 1019`: OPEN. No other script or workflow hard-codes the old default (grep of scripts and .github; send and watch scripts have none).
3. Tests, FIXTURE_TESTED: `node --test` on notify, verify, trigger: 24 tests, 24 pass, 0 fail. Diff vs base only changes expected 795 to 1019; no assertion weakened or removed. The verify fixture date change 20261228 to 20261231 is required to stay after the new default --since.
4. No gate, flag or CI weakening, no secrets, CODE-READ.

## Findings
- F1 (test gap, blocking per brief): mutation FIXTURE_TESTED. Deleting the normalisation line (`mailbox-notify.sh:41`) leaves 24/24 passing. The only absolute-path test uses a path under the checkout toplevel, which is already stripped to relative. Add a test with an absolute path to a mailbox file in a different directory (for example a temp clone containing `_docs/agent-mailbox/x.md`) expecting `-f file=_docs/agent-mailbox/x.md`, and one with an absolute non-mailbox path expecting it unchanged.
- F2 (doc, non-blocking): `_docs/agent-mailbox/README.md` still says default `#795` at lines 27 (Subscribe), 36 (Wrong issue), 43 (verify since the move to #795) and 57 (item 4). Update to 1019.

Re-review after F1 is welcome; F2 can ride along.
