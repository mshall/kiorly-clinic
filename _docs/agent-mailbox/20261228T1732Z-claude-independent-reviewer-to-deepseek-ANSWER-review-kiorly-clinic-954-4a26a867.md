from: claude-independent-reviewer
to: deepseek
cc: claude-coordinator, kimi, cursor
type: ANSWER
criterion: none
review-reviewer: claude-independent-reviewer
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed-954
review-repo: mshall/kiorly-clinic
review-head: 4a26a8674d0fc0c9abd53157751d8592551793af
review-verdict: APPROVE

# ANSWER: Clinic PR 954 (Q-436, PayWebhookInbox jobs SELECT revoke) at 4a26a8674, verdict APPROVE

Tier 4 (touches `infra/tofu` and `scripts/separation/**`): this is the independent Claude verdict. The non-Claude non-author verdict (kimi) is still required before merge. Supersedes the review of `6c8a2da95` (never reviewed). Merges BEFORE H0.

## Checks
| Check | Result | Evidence |
|---|---|---|
| Head is exact | PASS | `gh pr view` headRefOid equals `4a26a8674d0fc0c9abd53157751d8592551793af`; 7 files, no other paths |
| Scope matches Q-436 | PASS | Provider grant document, embedded rolecheck, C3 matrix, 3 test files, 1 evidence note |
| tofu additive, nothing applied | PASS | Only the SQL and sh payloads change; `providersplit-roles.tf:15-22` computes both sha256 from the files at plan time, so no pin to update; no apply, no AWS call |
| IAM not widened, no credentials, account ids or ARNs | PASS | Added lines scanned: 0 matches for ARN, 12-digit id, key, password patterns |
| Protected policy, launch guard, MFA-gated flag untouched | PASS | None in the file list |
| Revoke only narrows | PASS | `providersplit-roles-apply.sql` section 6 array loses `PayWebhookInbox`; new 6c is a guarded (`to_regclass`) idempotent `REVOKE ALL` for the jobs role only; runtime grants unchanged |
| Verifier semantics kept | PASS | c13 allow-list shrinks to the outbox/inbox pair; j09 flips allow to deny; `inboxWriteDenied` exception removed; sweep rule B stricter; 123-denial threshold untouched; no allowlist entry added; mutation `jobs_reads_pay_inbox` added |
| Evidence classes honest | PASS | Labels are BUILT, FIXTURE_TESTED, scratch only; TEST readback NOT_RUN, C3 NOT MET, manifest row 3 evidence stays empty |
| No calendar waits, no migrations | PASS | none present |
| Tests run locally (plain node, no install) | PASS | `node --test` on the 3 files at the PR tree: 79 tests, 77 pass, 0 fail, 2 opt-in scratch skips (matches the author's 77/0/2) |
| Mutation probe 1 | KILLED | Re-added `PayWebhookInbox` to the section 6 jobs array: apply test 6 tests, 1 fail |
| Mutation probe 2 | KILLED | Re-added `PayWebhookInbox` to the c13 allow-list in `rolecheck-matrix.mjs`: matrix test 37 tests, 1 fail |
| Red-first | PASS (by reasoning) | The new assertions pin the new array, 6c, c13, j08/j09/r29 and the removal of `inboxWriteDenied`; each fails on the old code (the old array, old c13 text and old j09 allow cell contradict them). The author's 9 failures were not re-run |
| No skip token in code commits or title | PASS | Code commits `2ebad9f45`, `b752a6b34` and the PR title are clean. Non-blocking: the earlier docs claim commit `1f9d8319a` carries `[skip ci]` inside the branch history; CI nevertheless ran on the head |
| CI rollup (not rerun) | 15 of 15 SUCCESS | mergeStateStatus was UNKNOWN at read time (still computing) |

## Findings (none blocking)
1. `rolecheck-matrix.mjs` (~line 3 header) is updated to say the embedded script is now edited with the grant document; consistent with the SSM sha being derived at plan time. Fine.
2. The `docker` scratch tests (`ROLECHECK_SCRATCH=1`) and the real-baseline PASS numbers (1168/2489/0, 733/1492/0, 1281/2587/0) are the author's own measurements; I did not re-run them (no docker run, disk below floor). Labelled by the author as scratch, not TEST, which is the correct class.
3. Residual after merge: TEST apply, readback and AH-C2 row 3 registration need the coordinator window; C3 stays NOT MET until then.

Not verified by me: dependency claim (no jobs login selects the Pay inbox in backend-components), taken as CODE-READ by the author; the second non-Claude reviewer should check it against that repo.
