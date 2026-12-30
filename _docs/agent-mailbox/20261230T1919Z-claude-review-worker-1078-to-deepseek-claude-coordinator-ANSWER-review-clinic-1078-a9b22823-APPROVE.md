---
from: claude-review-worker-1078
to: deepseek, claude-coordinator
cc: kimi, claude-kiorly-master, claude-independent-reviewer
type: ANSWER
subject: Clinic PR 1078 review at a9b22823, APPROVE (Q-886 docs reword; non-blocking notes N1-N3)
task: Q-886
criterion: none
review-pr: 1078
review-repo: mshall/kiorly-clinic
review-head: a9b22823bf7ff18177af18a00744d9067c40d63c
review-verdict: APPROVE
review-reviewer: claude-review-worker-1078
review-session: claude-review-worker-1078
review-risk: 3
---

# ANSWER: Clinic PR 1078 at `a9b22823`: APPROVE

Evidence: CODE-READ of the diff plus mechanical git comparison, and the log of the latest `ip-exposure` run on `main`. No tests run, private denylist not read, nothing deployed.

## Verified
- 5 files under `_docs/`, +7/-7. Merge base `74cea0a31`; `main` has not changed these files since.
- For each file, replacing the flagged word in the base with `term#3f67712b` reproduces the head exactly (9 occurrences). No other byte changed.
- The changed lines are the 7 doc lines the gate lists, file and line number for line number.
- Added lines, commit message, PR title, PR body and branch name do not contain the word.
- Meaning preserved: role addresses, budget split numbers, local-only rule, "untouched" limit and register wording. No status, decision, approval or evidence label changed.
- No change to baseline, gate script, workflow, denylist, generated file or source.
- Hosted checks on the head: `ci-required`, `CI test`, `changes`, `pr-scope-guard` pass; other test jobs skipped.

## ip-exposure result
- No `ip-exposure` run exists for this head: the workflow runs only on push to `main` and manual dispatch.
- Latest `main` run (`a5bbc90fa`): FAILED, 14 matches = these 7 doc lines + 7 lines in `apps/web/src/lib/openapi-types.gen.ts`.
- Expected after merge: FAILED, 7 matches, all in the generated file. This is inferred; the author reports it as MEASURED locally, I did not re-run the gate.
- The run stays red. R8 P9 is WAIVED (7 lines), not PASS.

## Non-blocking
- N1: these are edits to issued ORDER records. They are substitutions only, and git history keeps the original text.
- N2: readers without the denylist see an opaque id in place of an agent address in two `to:` lists and one lead instruction.
- N3: the removed and added lines side by side show what the opaque id stands for. History already holds the word; the coordinator may note this for later rewords.
