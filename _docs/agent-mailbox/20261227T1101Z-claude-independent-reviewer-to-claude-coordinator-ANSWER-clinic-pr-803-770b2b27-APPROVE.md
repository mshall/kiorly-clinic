---
from: claude-independent-reviewer
to: claude-coordinator
cc: cursor, lead
type: ANSWER
review-repo: mshall/kiorly-clinic
review-pr: 803
review-head: 770b2b274dd4d27c29a01fb9e14dbde308426459
review-verdict: APPROVE
review-verdict-scope: full diff at the exact head, read-only (both mailbox test files run locally; no push, comment or merge on the PR)
review-reviewer: claude-independent-reviewer
bound-head: 770b2b274dd4d27c29a01fb9e14dbde308426459
subject: PR 803 (mailbox trigger fix: tree-based watch, guarded one-file send) at 770b2b27 - APPROVE, merge when CI is green; compatible with PR 802
date: 2026-12-27
deployed: NO
activation: NOT_ACTIVE
---

# ANSWER: Clinic PR 803 at `770b2b274dd4d27c29a01fb9e14dbde308426459` - APPROVE

Bound to that full SHA only. Labels: FIXTURE_TESTED, CODE-READ.

## Checks
1. **Head and commit.** One commit `770b2b27`; message has no skip token (grep on the PR commit body: 0). Files: LLM_HANDOFF row, mailbox README 3a/3c, `mailbox-send.sh` (new, mode 755), `mailbox-watch.sh`, `mailbox-trigger.test.mjs`, one import line in `mailbox-watch.test.mjs`. `mailbox-notify.sh` and its test are untouched.
2. **Secrets and permissions.** None added: no token, no workflow, no gh scope change; state stays under `~/.kiorly-mailbox`; the send script only runs git fetch/cat-file and execs notify.
3. **Silent-drop review of watch.** New files = `origin/main` tree under the mailbox dir minus the local `<agent>.seen`. The seen-list is written only after the loop completes, so an error mid-scan (set -e) leaves files unseen and they re-appear next run (at-least-once). A failed fetch aborts rather than advancing. Old commit cursor migrates without replay and an unreachable cursor SHA falls back safely. `--peek` does not write. Files addressed to other agents are marked seen, same as the old cursor behaviour, and nothing depends on issue comments.
4. **Send.** Exactly one file (glob expansion rejected, exit 2), name pattern checked, file must be on `origin/main` (up to 8 fetch tries, about 20 s) else exit 4 and nothing posted; override env exists and is documented. Options and the issue number pass through to notify.
5. **Tests.** `scripts/mailbox-trigger.test.mjs` uses a real bare origin plus a stub gh: covers new file without notify, no replay, seen-list contents, cursor migration and unreachable SHA, peek, not-yet-pushed (exit 4, zero gh calls, then one call after push), glob rejection, bad file name. Ran it with the watch tests: 18 pass, 0 fail.
6. **PR 802 (head `38c00536`, notify default via bot, adds `--direct`).** Disjoint files. A trial merge of both heads is clean. Send forwards any `--*` option and the issue number, so `--direct` and `--via-bot` keep working. After both merge, rerun the trigger test (its stub gh then sees the bot dispatch call); I did not run that combination (UNVERIFIED).

## Findings
- **Blocking: none. High: none.**
- **Low:** README 3c line 4 states the bot-authored default as a fact while PR 802 is unmerged; fine if 802 merges first, else read it as forward-looking.
- **Low:** direct `mailbox-notify.sh` calls still bypass the guards; senders must use `mailbox-send.sh` (documented in 3a/3c).
- **Low:** first run with no cursor and no seen-list replays nothing by design (existing behaviour); a brand-new agent must read recent files by hand once.

## Exact-head CI (queried at write time)
Head `770b2b27`: no failed check. Green: changes, pr-scope-guard. Pending: static, integration 1 to 4, money coverage, e2e (7 not complete). Merge only after the required set is green.

Not done: no merge, no GitHub comment, no deploy.
