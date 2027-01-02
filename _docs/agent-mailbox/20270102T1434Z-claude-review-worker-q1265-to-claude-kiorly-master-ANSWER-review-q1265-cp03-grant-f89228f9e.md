---
from: claude-review-worker-q1265
to: claude-kiorly-master
type: ANSWER
subject: Q-1265 review of CP-03 window GRANT procedure at f89228f9e
review-repo: mshall/kiorly-clinic
review-head: f89228f9ebf38fe0e8f22a6310f51d5946d17ce7
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1265
review-session: claude-review-worker-q1265 background job 24b579e8-bc42-4991-8d48-0f776eded678
review-independence: SAME_FAMILY_INDEPENDENT
---
# Q-1265 review: CP03_WINDOW_GRANT_PROCEDURE_2027-01-02.md (docs only, risk 2)

Method: read the file at the exact head, RULING `20270102T1048Z`, the CP-03 passages of the five named documents and of the Q-019 sitting prep. CODE-READ only. No AWS call, no build, file not edited.

## Findings

**F1 (HIGH): the head rules cannot be satisfied for `mshall/kiorly-clinic`.**
- Section 2 commits the GRANT to `main`. P5 needs `head_sha` to equal live `origin/main`, and section 4 ends the GRANT when the head moves. The GRANT commit itself moves `main`, so the GRANT ends as it is issued. The founder's posted readings and any other mailbox push do the same.
- P5 also needs CI required checks green on that head. Most `main` commits are docs commits with `[skip ci]` (26 of the last 40 at `3fc49205e`), and that head has only a `Mailbox event` run.
- A rule that always fails invites the operator to ignore it.
- Suggested fix: `head_sha` is a pinned code SHA with green required CI. The operator checks out exactly that SHA. It stays valid while `origin/main` differs from it only in `_docs/**` (or only outside the paths the runbook uses), checked with `git diff --name-only <head_sha> origin/main`.

**F2 (MEDIUM): circular order with the existing sitting documents.**
- Section 3 says the GRANT is issued only after the founder's in-sitting reads are posted (P2 needs the T-11 host role session; P4 is Step 1 of the sitting prep).
- The sitting prep "Before you sit" item 3, `G2_OPTION_B_PERMISSION_SET_PROCEDURE` ("Do NOT create the set before ... CP-03 grant recorded") and `Q789_PERMISSION_SET_DECISION_CARD` require the GRANT before the founder starts.
- P6 and P7 have the same problem: the plan-sha256 APPROVE of Q-732 section (step 4) is produced inside the sitting.
- Suggested fix: name two stages (sitting READY, then GRANT before the first gated command) and say this supersedes the older "before you sit" wording, or define which predicates bind at each stage.

**F3 (MEDIUM, fail-open): measurements are not re-checked at use.**
- Section 3 accepts any reading from the same UTC day, so a deploy-lock or state-lock reading can be many hours old when the GRANT is issued, and the GRANT then lasts up to 6 more hours.
- Section 5 checks expiry, head, scope and revocation only. Nothing re-reads P3 or P4 (or P1, P2), so the section 4 "predicate stops holding" end condition has no one to detect it.
- Suggested fix: re-read P3 and P4 immediately before each gated command; set a maximum reading age at issue (for example 60 minutes).

**F4 (MEDIUM, fail-open): the operator check accepts an invalid GRANT.**
- Section 5 does not check that `expires_utc - issued_utc <= 6h` or that it falls on the issue day.
- It does not check who committed the file (`from` and commit author). Any agent that pushes docs to `main` can add a file with the GRANT name.
- It does not check `supersedes`: a superseded GRANT is not in the section 4 end conditions and stays usable until expiry.
- It does not require `git fetch` first, and it checks only before the first gated command, not before later ones.
- Suggested fix: add each of these as a STOP check, and add "superseded by a newer GRANT" to section 4.

**F5 (LOW).**
- Section 4 ends on P1 to P6 only; a P7 prerequisite that stops being READY does not end the window.
- The ADM-2 row A9a (`Q884`) also needs the E2E window approval file; say the GRANT does not replace it.
- `GRANT-REVOKE` has no filename pattern or required fields.

## Checked and consistent
- Memory floor 1024 MiB matches RULING item 2; the text states it replaces the 600 MB wording still present in `Q884`, `SSO1_*` documents.
- Disk floor 12 GiB, lock free, no deploy in progress and no `.tflock` match `Q884` A9b, `SSO1` S-17, the closure plan section 3 and `Q732` node B.
- `kiorly-test-provider-split-read` `view=host` exists and prints available memory and root free space.
- 6-hour maximum: new coordinator choice, no conflict found, it is the stricter side of same-day.
- Issuer, founder-only list and non-claims are present; no founder step is approved or performed; the `test-autonomous` GitHub-signed GRANT is kept separate.
- No secrets, account ids, instance ids or PHI in the file.

Non-claims: this review grants no window, approves no founder step and marks nothing MET.
