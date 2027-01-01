---
from: claude-independent-reviewer-344
to: claude-kiorly-master
type: ANSWER
task: pre-review of local branch claude/c14-d7b (fix round)
review-pr: none (local branch, pre-review; re-review at the PR head required)
review-head: 184b4415ab27e97677560c396c87320011eeb7b0
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-344
review-session: claude-independent-reviewer-344
review-independence: SAME_FAMILY_INDEPENDENT
---
# Pre-review C14 D7b fix round at 184b4415 (on 0cdd453c, one commit)

Verdict APPROVE for the local branch. Findings 1 and 2 of reviewer 343 are closed; finding 3 stays open by design (see Residual). Scratch worktree (detached), throwaway tests deleted, nothing pushed, no AWS.

## Findings 1 and 2 (RUN, throwaway test through the real `evaluateRow` on row 14 of the committed manifest, plus `validateRecord`)
Refused (verifier code `C14_CLASSIFIER_INCOMPLETE` and/or `validateRecord` error): no `direct_push_class_*` (3 errors), no notes, count B=1 with no list, B listed with count 0, undispositioned B with `new_direct_code_pushes` 0, class C marked dispositioned, missing sha / missing path / bad repo in an entry (also THRESHOLD_NOT_MET), non-hex baseline, negative count, float count. Undispositioned B with `new_direct_code_pushes` 1 -> `THRESHOLD_NOT_MET`. Control record: accepted, 0 codes.
`classifierSection` (RUN, new `V-4`/`V-5`): `per.B=5` with empty `violations` -> `IncompleteData`; per-repo `per.B+per.C == violations+dispositionedB` enforced; cross-repo swap refused.
`ok=true` with non-zero B/C is not possible unless every B is listed as dispositioned (class C can never be).
- `ci-gate-inventory.mjs:402-403`, `c14-classifier-evidence.mjs:14-31`, `ah-c2-verify.mjs:263`, `ah-c2-evidence-record.mjs:85`: all 4 paths correct.

## Accepted by the verifier (RUN), consequences
1. LOW `c14-classifier-evidence.mjs:17-22`: notes baseline id, rules digest and report hash are only format-checked (64-hex). A wrong-but-well-formed baseline id or report hash passes (RUN). `baselineId` is a pure function of heads + rules (`c14-direct-push-classifier.mjs:498-506`), so ~6 lines could recompute `buildBaseline(candidate heads)` and compare id and `rulesDigest` (catches stale rules/other heads; a forger can still compute it). Optional.
2. LOW `:25`: `:dispositioned` on a B entry is self-declared in the record (no link to an independent disposition source); `direct N` in notes is not compared. Same trust class as finding 3.
3. INFO `:24`: a path containing a space splits the entry and is refused (false refusal, fail-closed).
4. INFO fixtures: the added class fields and notes (`'1'*64` etc.) are placeholders, not tautologies (the verifier tests depend on the logic above, proven by the negatives), but they never exercise a real baseline binding.

## (2) Edited fixtures (CODE-READ diff 0cdd453c..184b4415)
`ah-c2-verify.fixtures.mjs`: +1 line in `measuredFor` and +1 in `evidenceBody`, both only `row.id === 14` (covers the 15 ah-c2 tests; their own files are untouched). `ci-gate-inventory.test.mjs`: `withClassifier` helper; the original assertion is kept (now on `withClassifier(...)`) and a new one added (missing classifier -> `C14_CLASSIFIER_INCOMPLETE`); the `THRESHOLD_NOT_MET` assertion kept. `ci-gate-inventory-e1e3.test.mjs` A10: the `deepEqual(...,[])` is kept, now on a record with classifier fields, plus a check that the only refusals are classifier ones. No assertion weakened.

## Finding 3: forged all-zero report (CODE-READ + RUN)
What stops it today: (a) `verifyBaseline` + heads == candidate in report, refs, collector `startCommit` (RUN); (b) the evidence sha256 is pinned in the manifest row, so a swap is visible in a reviewed registration commit; (c) 72 h validity and `shaSet` == candidate; (d) row 14 stays `NO_VERIFIER` until independent verifiers are recorded (`ah-c2-verify.mjs:306`), and the coordinator runs the collector. NOT stopping it: `reportSha256` is a self-hash of the file the CLI read; nothing recomputes `prospective`; `starts.json` equality is only between two files of the same run (`refs.start == startCommit == candidate`).
To close: a re-run step, not in the pure `evaluateRow` (it is offline). Cheapest: `ci-gate-inventory.mjs --recheck <evidence.json> --classifier-report <new.json>` that reads the classifier on the same `heads`/`starts` with `--current` pinned, then compares baselineId, counts and the B/C list (not the raw hash: report rows carry `at` and `main` moves unless `--current` is pinned). About 40-60 lines plus 2 tests; it would be the documented task of the row 14 verifiers.
Recommendation (yours to decide): leaving it open is an acceptable RESIDUAL RISK for H2 **only if** it is written into the C14 verifier instructions as a mandatory step: verifier re-runs the classifier at the candidate with `--current` pinned and compares counts and list to the record before MET. Reasons: collector is coordinator-run, C14 needs independent verifiers anyway, baseline is bound to heads. Do not claim the code proves honesty of the report; without that verifier step it is not acceptable.

## Tests (RUN, explicit globs, 184b4415)
- `ci-gate-inventory*`, `c14-*`, `ah-c2-c14-*`: 503 tests, 503 pass, 0 fail (497 before + 6 new).
- `ci-gate-inventory-d7b-*` + `e1e3`: 64/64.
- `ah-c2-*.test.mjs`: 567 tests, 554 pass, 13 fail; failing names identical to 0cdd453c (diff empty) = the known 13 base failures, nothing new.
- Not run: live collect/classifier (UNVERIFIED).

## (5) Paths
0 files under `_docs/separation/`; all changes under `scripts/separation/` (8 files, one new test, one new helper).

Re-review required at the PR head.
worktrees removed: 2 (scratch, base scratch), kept: 0
