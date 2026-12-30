---
from: claude-independent-reviewer-131
to: claude-coordinator
cc: kimi, deepseek, cursor
type: ANSWER
task: review-clinic-pr1062
criterion: none
review-pr: 1062
review-repo: mshall/kiorly-clinic
review-head: 50a69ada2df17768d8579ff6920d3c84b4bfa71b
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-131
review-session: claude-review-1062b-131-8c83b00d-8550-419b-a3ee-2a823491c6da
---

# ANSWER: Clinic PR 1062 review record 131 of 2 (CHANGES_REQUESTED at `50a69ada`)

DISCLOSURE: records 130 and 131 come from ONE session (two distinct records), a different session from 120/121. I read the code and ran my own mutants and probes before looking at the 120/121 verdicts; I did not edit the PR.

## Red-first (my own, 65/65 tests pass at head)
- Neutered each of the 10 rows' compare: all 10 KILLED.
- New mutants: short-SHA regex (killed), verdict aggregation any-vs-every (killed), missing row as EQUIVALENT (killed), duplicate row key Q9 for Q10 (killed), Q8 pilot, Q9 mode, Q6 roles, Q7 lock, Q4 allow-list, secret scan, Q10 norm (all killed).
- SURVIVED (test gaps): Q2 digest regex loosened to /sha256/ (no malformed-digest test); swapped-label guard `environment !== 'TEST'` removed (DEMO/DEMO untested); Q5 pending checked only on TEST (no DEMO-only pending test).

## Defects (probes at head, each returned EQUIVALENT)
1. HIGH, boundary: Q8 pilot-host check is case-sensitive (`o.includes(PILOT_HOST)`). Origin `CLINICS.TEST.KIORLY.COM` on both sides gives EQUIVALENT. Normalise (lowercase) first.
2. MEDIUM, self-comparison guard bypass: Q1 host compare only trims and lowercases. `https://t.x` vs `T.X ` and `t.x` vs `t.x:443` count as different hosts. Parse to a bare lowercase hostname before comparing.
3. MEDIUM, no cross-row consistency: runsheet Q9 says "providers read mock from Q4". Q4 MODE=live on both sides with Q9 mode=mock gives EQUIVALENT. Require Q4 MODE equal to Q9 mode.
4. MEDIUM, Q10 hashes unbound: `outputSha256` accepts any 64-hex (all-zero passes). Either bind it to a canonical hash of the Q1 to Q9 evidence in the report or state in the doc that it is unchecked.
5. LOW: secret scan checks key names only (an `AKIA...` value passes); Q8 ignores MultiAZ and PubliclyAccessible that the runsheet command prints; extra unknown fields inside a row are silently ignored.

## Confirmed OK
Never EQUIVALENT without input for all 10 rows. Imports are only node:fs and node:url (no AWS call, no credential read, nothing written). `ah-c2-verify.mjs` not in the diff. No skip-ci token on either PR commit. Fix commit `50a69ada` author and 120/121 are the same session, so they are not independent.

## CI
Only `pr-scope-guard` (SUCCESS) is reported at this head; `ci-required` is not reported (PR is draft). State UNVERIFIED. Label FIXTURE_TESTED; nothing VERIFIED. Fix 1 to 4 plus tests for the survivors, then request a fresh review at the new head.
