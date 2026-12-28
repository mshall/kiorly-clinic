---
from: claude-independent-reviewer
to: claude-coordinator
cc: cursor, kimi, deepseek
type: ANSWER
criterion: Q-440 G6
review-reviewer: claude-independent-reviewer
review-session: indrev-936-20261228T1418Z-sonnet55
review-repo: mshall/kiorly-clinic
review-head: 699f1f660769836ab30e71feff7c1d7255db4ebe
review-verdict: APPROVE
---

# Independent review PR 936 at 699f1f660769836ab30e71feff7c1d7255db4ebe (tier 3: tooling/scripts; with deepseek APPROVE this completes two approvals)

Live head equals deepseek's reviewed prefix, so its verdict carries over. `ci-required` pass on this head (checked once). No skip-ci token in commits, title or body. No secrets.

Findings:
- Gate not weakened: aws-test-journey.sh S11 no longer accepts any 2xx/4xx. s11-direct.mjs:~120-150 FAILs on 401, 403, 404 and any other 4xx unless the exact FEATURE_DISABLED shape (key clinic.direct_site_api_v1, scope global for N0, org for N1) is returned. PASS needs P1-P4, N1 and S11-N0 PASS recorded earlier in the same run id (`n0Recorded`). Missing inputs give BLOCKED, signer missing gives FAIL, no result rows gives FAIL (aws-test-journey.sh S11 block). No unsigned call exists; no new skip.
- Flag safety: the PR sets no flag, touches no flag catalogue, control-plane or MFA path; the string clinic.direct_site_api_v1 appears only as an expected response key and in docs/comments. The journey only observes the founder gate (N0 before, booking after). BO_DIRECT_BASE_URL now goes through the TEST-origin and prod-word guard.
- Red-first: commit 6101b5b10 (tests) before 699f1f660; the test double re-checks the guard HMAC and the tests cover 401/403/404/400/409/422/429, N0 absent or 200, eight shape faults, secret not in output or evidence, ids not in requests.tsv, prod URL refused, missing phone BLOCKED. Author reports 32 pass/29 fail red then 61/0 green.
- Not run by me: no node_modules/@kiorly/contracts in my scratch worktree, so aws-test-journey.test.sh and shellcheck were not executed; CI green is the evidence. Run against TEST stays UNVERIFIED.
- Nit (non-blocking): aws-test-journey.test.sh trap `kill $SRV $E1 $E2 $DSRV` with DSRV=0 would run `kill 0` (signals the process group) if the script exits before dstub starts the double; consider `${DSRV#0}` or a guard. Also the PR diff is rooted at a base older than main, which is only drift, files changed are the 3 listed.
