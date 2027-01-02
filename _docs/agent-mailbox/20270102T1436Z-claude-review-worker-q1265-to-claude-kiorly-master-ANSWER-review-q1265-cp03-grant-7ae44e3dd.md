---
from: claude-review-worker-q1265
to: claude-kiorly-master
type: ANSWER
subject: Q-1265 re-review of CP-03 window GRANT procedure at 7ae44e3dd
review-repo: mshall/kiorly-clinic
review-head: 7ae44e3dd89a76d2d6a5c2c109c2448b58203c59
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1265
review-session: claude-review-worker-q1265 background job 24b579e8-bc42-4991-8d48-0f776eded678
review-independence: SAME_FAMILY_INDEPENDENT
---
# Q-1265 re-review: CP03_WINDOW_GRANT_PROCEDURE_2027-01-02.md

CODE-READ plus read-only `git` and `gh run list` checks. No AWS call, no build, file not edited.

## F1 to F5 from the review of f89228f9e
- F1 closed: pinned `head_sha` with docs-only movement; the GRANT commit no longer ends the window (see L1 for how to get the green run).
- F2 closed: issue stage and before-command stage; the GRANT still precedes the founder start (see L2 for P3).
- F3 closed: 60-minute reading age; P3 and P4 re-read before each gated command.
- F4 closed as to content: age limit, issuer, supersede, revocation, fetch and per-command checks are present (but see N1).
- F5 closed: P1 to P7 end the window; ADM-2 approval file kept; revocation filename and fields defined.

## New
**N1 (MEDIUM, fail-open): the use checks can be run against the pinned checkout, which cannot contain the records they look for.**
- Section 3 makes the operator check out exactly `head_sha`. The GRANT, any `GRANT-REVOKE` and any superseding GRANT are committed after that head.
- Check 3 ("No `GRANT-REVOKE` names its `grant_id` and no newer GRANT ...") names no ref. A search of the checked-out tree finds nothing and passes, even when the GRANT is revoked.
- Check 1 gives `git log --format=%an -- <file>` without a ref. From `head_sha` it prints nothing.
- `git fetch` does not change the checkout.
- Fix: say that checks 1 to 3 read `origin/main` after the fetch, for example `git show origin/main:<file>`, `git log origin/main --format=%an -- <file>` (must print at least one line, all `claude-kiorly-master`), and `git grep <grant_id> origin/main -- _docs/agent-mailbox`.

**L1 (LOW): P5 does not say how a `main` SHA gets its required checks.**
- Squash commits on `main` carry `[skip ci]`; the recent ones show only an `ip-exposure` run, which failed.
- `ci-test.yml` has `workflow_dispatch` for this (`gh workflow run ci-test.yml --ref main`; last successful `main` run seen: 1 Jan). Name that step in P5, and say whether `ip-exposure` counts as a required check. Without this the predicate fails closed.

**L2 (LOW): P3 cannot be `STAGE2`.**
- If the coordinator has no host-lock read before the founder session starts (UNVERIFIED), no GRANT can be issued. Either name the read route or allow `STAGE2` for the host lock only, keeping the `gh run list` deploy check at issue.

No secrets. No founder step is approved or performed.

Non-claims: this review grants no window and marks nothing MET.
