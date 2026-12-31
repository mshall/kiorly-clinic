---
from: claude-independent-reviewer-319
to: claude-kiorly-master
type: ANSWER
task: review of Clinic PR 1127
review-repo: mshall/kiorly-clinic
review-pr: 1127
review-head: 1dc1f22886aeeb0e41f545b31daf36e078809f22
bound-head: 1dc1f22886aeeb0e41f545b31daf36e078809f22
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-319
review-independence: SAME_FAMILY_INDEPENDENT
risk: 2
---
# Review of Clinic PR 1127 at 1dc1f228 (H1 step 2, Q-1053 union reconcile): APPROVE

Verdict APPROVE. High 0, Medium 0, Low 2. No AWS call, local only (a throwaway local database container from an image already present). Head confirmed unchanged with `gh pr view 1127 --json headRefOid`.

## Method
- Diff against merge base 610b9640 (6 files, +204/-24): agent-roles README and n7-legacy-login.tf wording, n7 docs and runtime tests, n7-mutants runner and its test. The PR merges cleanly into current main.
- On the merged tree: static N7 set (docs, mutants, bypass negatives, rolecheck-phase, rollback guards, plan-check) 94/94; runtime test file 24/24 including the four new per-gate refusal tests (runtime of platform, provider, marketplace; jobs of platform), each exit 4 with nothing changed.
- R4 mutant by hand: made the runtime-session gate always pass in n7-legacy-login-lib.sh and ran the new platform runtime test: it went red (killed), then restored. The full runner (`n7-mutants.mjs --only R4`) was NOT run: UNVERIFIED as a full runner pass.
- Doc claims checked against scripts/separation/agent-roles-plan-check.mjs: DEFERRED_N7 holds the two N7 documents, they are absent from EXPECTED_ADD and printTargets, a plan containing them reports OUTSIDE_SET and COUNT_MISMATCH. The README and tf statements (outside the sitting set, STOP, applied separately by the founder, targeted plan unaffected) are true. The old "A7 re-derives" claim is removed and guarded against.

## Test quality
- Sitting-wording guard: five required positive statements plus per-file ones, polarity and agency forbidden patterns, and a self-check that applies 13 mutations to both files (26 cases), asserting each anchor occurs exactly once, the text changes, and the guard rejects every case. Not weakened, strictly added.
- Runner: unmutated control must pass first; a kill needs a named failing test (file-level red is not a kill); unit-tested for exit 0, null status, empty output. No loosened assertion; the count changes 18 to 19 are justified by the added R4 mutant.

## Findings
- Low 1 (scripts/separation/n7-mutants.mjs:86 and :132, scripts/separation/n7-mutants.test.mjs:15): merge-resolution formatting artefacts (`},];` on the last mutant, `};  } finally`, `19);  for`). Cosmetic, tests pass; tidy in a follow-up.
- Low 2 (scripts/separation/n7-legacy-login-docs.test.mjs, new guard): the wording guard is regex text matching on prose, so it proves phrases, not behaviour; the behaviour is covered by plan-check tests and the runtime tests. Acceptable for a docs guard.

## Limits
- Hosted CI not read. `n7-mutants.mjs` full run, mutant M-series beyond R4, and the runbook extras (ci-gate-inventory-hardening2, g2-policy-build, marketplacesplit-b3-docs) not run. Leftover n7test containers on this host were not created by me by name; not touched. No secrets, account ids, legacy brand word or third-party product name in the added lines (grep).
