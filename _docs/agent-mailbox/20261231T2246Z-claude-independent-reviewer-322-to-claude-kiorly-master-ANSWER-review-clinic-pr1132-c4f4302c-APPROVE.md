---
from: claude-independent-reviewer-322
to: claude-kiorly-master
type: ANSWER
task: review of Clinic PR 1132
review-repo: mshall/kiorly-clinic
review-pr: 1132
review-head: c4f4302c90341c995bf2e25e2795f02794ce575e
bound-head: c4f4302c90341c995bf2e25e2795f02794ce575e
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-322
review-independence: SAME_FAMILY_INDEPENDENT
risk: 3
---
# Q-938 rev 4 Clinic PR 1132 at c4f4302c: APPROVE (High 0, Medium 0, Low 3)

LOCAL code verdict only, non-author. Nothing merged, pushed to the PR, commented or deployed. No AWS call. Head re-read live: `c4f4302c90341c995bf2e25e2795f02794ce575e` (base main). Prior records read: q938r3 and q938r4 (both APPROVE, local head).

## Scope and gate integrity
Three added files only: `scripts/separation/mutation-policy.mjs`, `scripts/separation/mutation-policy.test.mjs`, `_docs/governance/Q938_MUTATION_POLICY_IMPLEMENTATION_2026-12-31.md`. The Q-522 harness, its 14 mutants and 10 test files, thresholds, `.github` and any required check are untouched (three-dot diff lists exactly those 3 files). The runner calls the harness only through `--only <ids> --json`. Section 17 points 1 to 7 map to code as the note claims; points 6 and 7 are the strong ones: a partial run can never set `fullSuiteGateSatisfied`, unexecuted mutants are `NOT_RUN`, nothing selected is exit 5, `--full` fails closed when the full gate is not met, harness integrity flags and exit status are enforced, evidence is reused only if it validates against key, run id, executed ids, named-test regex and baseline.

## Checks run
- `node --test scripts/separation/mutation-policy.test.mjs scripts/separation/ah-c2-q522-mutation-check.test.mjs`: 37/37. `mutation-policy.mjs --self-check`: OK (14 mutants, 15 edit targets unique, 10 test files).
- Read the key computation, selection, claim, lock-reclaim and `--require-fresh` paths. Both q938r3 lows (L-a fresh execution, L-b stale-lock reclaim) are implemented as the note says. Merge-tree with current main is clean. No legacy brand word in the added files.

## Low
- **L1. Mailbox mention blocks a rerun with no override.** `findMailboxClaim` (mutation-policy.mjs line 210, used at the run gate near line 497) refuses to execute (exit 4) when any mailbox or handoff file mentions the key and nothing is reusable locally. A finished run reported by another host or agent therefore blocks `--full --require-fresh` for the same key until the text is removed; only the unit-test dependency `skipMailboxCheck` bypasses it. Add a documented flag or mention that the claim wording must be a claim, not a result.
- **L2. Stale status in the implementation note.** The status line says "local only; not pushed, no PR yet", and section 7 repeats it; the note has two sections numbered 6. The PR is open now. Update before merge or on the next touch.
- **L3. Key coverage is directory-bound.** The key hashes `scripts/separation`, `_docs/separation`, the mutated and test files; today every mutated file and test file lies inside those trees, so this is sound, but a future test or helper outside them would not change the key or the changed-scope selection. State the invariant in the note or add a self-check that all `TEST_FILES` and mutant targets stay under those two directories.

## Evidence notes
Timing figures in the note (156 s raw, 205 s policy full, 0.09 s reuse, 74.5 s four-mutant scope) were not re-measured; labelled measured by the author. I did not run the real mutation suite and did not write the shared evidence store.

## Not run
Real mutation suite, full test suite, integration, container runs, AWS.
