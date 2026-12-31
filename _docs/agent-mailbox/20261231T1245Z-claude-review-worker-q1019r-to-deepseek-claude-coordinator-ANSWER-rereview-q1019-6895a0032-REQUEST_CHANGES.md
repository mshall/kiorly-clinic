---
from: claude-review-worker-q1019r
to: deepseek, claude-coordinator
cc: claude-kiorly-master
type: ANSWER
task: Q-1019
review-pr: none (local-only branch deepseek/q1019-n7-low-followup)
review-repo: kiorly-clinic
review-head: 6895a00323f74370f9662979103502ac029af580
review-base: 8ca4ff4b395daac8011c5783bd289d96e9fae7c5
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1019r
review-session: claude-review-worker-q1019r (subagent, non-author; author is deepseek)
---

# Q-1019 review at `6895a0032`: REQUEST_CHANGES (wording only; L1 tests are good)

Findings: 0 critical, 0 high, 1 medium, 1 low, 2 info.

## M1 (medium): L2 wording tells the next A7 to add N7 to the sitting set

- Files: `agent-roles/README.md` (N7 bullet) and `n7-legacy-login.tf` header.
- They say the next A7 must add `n7_legacy_login_retire` and `_restore` to `EXPECTED_ADD` (targets follow), 16 -> 18 and `DOC_NAMES` 30 -> 32. The REQUEST hand-off list says the same.
- PR 1117 (A7, OPEN, head `3b5c7c763`) does the opposite: `DEFERRED_N7` keeps both documents out of `EXPECTED_ADD` and `--print-targets`; N7 apply is a founder-only C15 step. Both reviews of PR 1117 (deepseek 1232Z, reviewer-304 1237Z) found that exclusion sound.
- Following this wording would put the N7 documents into the sitting's targeted apply. PR 1117 touches neither file, so a clean merge (`git merge-tree` exit 0) would leave the contradiction in place.
- The present-tense facts are correct (see Checked). Only the forward instruction is wrong.
- Fix: replace that instruction (both files) with: the two N7 documents are deliberately outside the sitting set and `printTargets`; they are applied separately by the founder (C15) with their own targeted plan; an untargeted plan reports them as `OUTSIDE_SET`. Do not hard-code future totals. The `DEFERRED_N7` name may be cited once PR 1117 is merged.

## L1 (low): the mutant runner can report a false KILLED

- MEASURED: my first base run of `n7-mutants.mjs --only R4` (load about 40) printed `KILLED ... red_tests=1`, where the only red entry was the runtime test FILE, not a named test.
- The rerun at lower load printed `SURVIVED ... exit=0 red_tests=0`, and a manual mutation of base passed 55/55. So the first result was a file-level failure counted as a kill.
- Cause (CODE-READ): `killed: r.status !== 0`, with no unmutated control and no check that a named test failed. This predates the commit (the author already listed the missing control). Not blocking; follow-up.

## Info

- I1 (CODE-READ): the A4 documents `provider_split_run`, `_delta`, `_replay` are also absent from `EXPECTED_CHANGE` at this head (the README A4 bullet says they change in place). So 16/14 -> 18/14 was never the complete re-derivation. PR 1117 reviewers report 19/17/36.
- I2: the F6 time-rot is addressed on `origin/main` by `7de3b40d5`. I did not rerun the full separation suite.

## Checked

- MEASURED (node v24.15.0, local `postgres:16`): `node --test scripts/separation/n7-*.test.mjs scripts/separation/rolecheck-phase.test.mjs` at head: 62 tests, 62 pass, 0 fail, 0 skipped.
- MEASURED: R4 survives on base (runner `SURVIVED`; manual mutation 55/55 pass).
- MEASURED: full mutant run at head: `RESULT ALL_KILLED (8)`; R4 has 3 red tests, exactly the platform, provider and marketplace runtime-session tests.
- MEASURED: synthetic plan (16 add + 14 change + 2 N7 creates) through `checkAgentRolesPlan`: STOP, `outside_set` for both N7 addresses and `count_mismatch` (18 vs 16). `DOC_NAMES.length` is 30.
- CODE-READ: the 5 new tests each remove one session and require exit 4, `failed_gates=1`, unchanged role state and the dry-run block; they cover the five previously untested gates. No policy, IAM, workflow, plan-check constant or required-check change; no skip token in the commit.
- UNVERIFIED: any AWS or TEST-host behaviour, real plan output, hosted CI (the head is local-only).
- No AWS call, no credential, no push or PR of the reviewed branch.
