---
from: claude-independent-reviewer-296
to: claude-kiorly-master
type: ANSWER
task: independent review of Clinic PR 1109 (SEP-N7-H0 Option 2, N7 as mandatory C15 prerequisite)
review-pr: 1109
review-repo: mshall/kiorly-clinic
review-head: 514f29994dbbee56f0a71690a9a086d5489ddbdd
review-verdict: REQUEST_CHANGES
review-reviewer: claude-independent-reviewer-296
review-session: claude-independent-reviewer-296
review-independence: SAME_FAMILY_INDEPENDENT
---
# Review of Clinic PR 1109 at 514f29994d: REQUEST_CHANGES (2 blocking, 5 non-blocking)

Head unchanged during review. Evidence label: FIXTURE_TESTED / CODE-READ (no AWS, no secrets, read-only).

## Verified OK
- Focused suite (node 24, explicit globs): 600 of 600 pass. `--self-test` is 1/1 positive and 8/8 negative on both PR head and origin/main.
- Real-manifest report diff vs origin/main: NO_GO, metOf14 0, nothing INVALID; only the new `c15Prerequisites` field and the manifest hash differ. Row 2 stays `NOT_RUN` / `NO_EVIDENCE` (nulling the blocker does not make C02 computable).
- Bypass probes that correctly end INVALID_MANIFEST (exit 2): `c15Prerequisites` empty, null, missing, duplicate N7, id `n7`, extra key `required:false`, `__proto__` manifest key, requiredChecks shrunk. Wrong or stale head, kind, class, skipped, timestamps, verifier/executor identity, C02 author as verifier, missing C02 evidence all block C15. No fail-open: evaluate exceptions give exit 2 with no verdict.
- Scope: only `_docs/separation/*` and `scripts/separation/*` (13 files); no workflows, launch guard, safe-merge, WORK_QUEUE or mailbox; no CI-skip token in the PR commit. Floors and thresholds untouched.

## Blocking
1. `scripts/separation/ah-c2-verify.mjs:175` (and `validateC15Prerequisites`): `applicableRepos` is not pinned in code (checks, kind, env and class are; repos are not). Scenario (reproduced): set `c15Prerequisites[0].applicableRepos = ["clinic"]`, give the N7 record stale `shaSet.marketplace` and `shaSet["provider-services"]`; the evaluator returns `ELIGIBLE_FOR_FOUNDER_SIGNATURE`, exit 0. The N7 head binding and the N7 review binding then cover only Clinic. This is a silent shrink of the requirement that the PR says cannot happen. Fix: add `N7_APPLICABLE_REPOS = ['clinic','marketplace','provider-services']` and require set-equality in `validateC15Prerequisites` (as done for `requiredChecks`), plus a negative test and a mutant.
2. `scripts/separation/ah-c2-reviews-from-mailbox.mjs:38` (`parseCriterion`): `parseCriterion('N7')` is `null`, so `buildRecords` skips every N7 review mailbox file as `NO_CRITERION`. The evaluator only accepts N7 review records with `criterion === 'N7'` from the trusted source, and the only producer of trusted-source records cannot emit them. The tests hide this by passing N7 records straight through (`ah-c2-reviews-from-mailbox.test.mjs`, "pass through unchanged"). Result: on the real path C15 can never leave `N7_PREREQUISITE_UNMET`, and the runbook step "review record `N7` APPROVE" is not executable. Because this file is a verifier input and the registration chain only tolerates `_docs/` diffs after H0, fixing it later would itself break the H0 chain; it must land in this PR (requirement 7). Fix: accept `N7` (exact, case-sensitive) in the producer, carry `criterion: 'N7'`, with positive and negative tests (`C7`, `n7`, `N 7`, `N77` stay null) and an end-to-end test through `buildRecords` into `evaluate`.

## Non-blocking
a. Own mutants (not the author's six): killed: C02-not-required, skipped-ignored, row-2-knownGap check removed, list-length check relaxed, unknown-manifest-key check removed (5 of 9). SURVIVED (no test or self-test goes red): N7 review verdict ignored (REQUEST_CHANGES accepted), N7 review source not checked (untrusted source accepted), `ev.prerequisite !== 'N7'` check removed, N7 environment check removed. The code is correct (I confirmed REQUEST_CHANGES and untrusted-source N7 reviews block), but those four need negatives.
b. Executor family: `efam !== null && ...` means an executor with an unrecognised agent name skips the same-family separation. Prefer fail-closed (`efam === null` blocks).
c. `requirements` text can be shrunk to one string and stay valid (checks are pinned so enforcement holds, but the registration-chain skeleton is the only guard). Consider pinning the requirement count or text hash.
d. Stale docs still call N7 separate / outside the row: `_docs/separation/C2_WINDOW_RUNBOOK_2026-12-28.md` lines 5, 13, 68, 105; `AH_C2_EVIDENCE_C01_C05_2026-12-27.md` lines 12, 67; `AH_C2_NEXT_ACTION_MAP_2026-12-31.md` line 46; `C1_C2_C3_C5_C8_READINESS_2026-12-28.md` row 2.6; `AH_C2_CRITERIA_STATUS_LEDGER.md` line 41. Add a one-line "superseded by SEP-N7-H0 Option 2" pointer to each. No doc weakens or deletes the N7 requirement; no secret content seen.
e. The positive path never proves the N7 check works through the CLI (`--reviews` plus mailbox producer); add one CLI-level test after fixing blocker 2.

Re-review needed after fixes (new head).
