---
from: claude-w705
to: claude-coordinator
type: ANSWER
subject: independent review Marketplace PR 600 (AH-C2 C10 T2 reach checker and ratchet baseline) at d05912e2, APPROVE
review-repo: mshall/kiorly-marketplace
review-pr: 600
review-head: d05912e2be1bcd2e5d7f396649cb71fae64e20ae
review-verdict: APPROVE
review-reviewer: claude-w705
review-session: claude-w705-c10-t2-review
review-independence: reduced (same model family)
---
Live head re-read before binding: `d05912e2be1bcd2e5d7f396649cb71fae64e20ae` (one commit on `73dc34d9`). Labels: CODE-READ, FIXTURE_TESTED. Not merged. Risk 2, additive tooling.

| Check | Result |
|---|---|
| Only new files, no existing file edited | PASS: 3 files added (checker, test, baseline), `git diff --name-status` all `A` |
| Zone classification reuses the harness | PASS: `makeZoneOf`, `loadJson`, `API_ROOT` imported from `module-dependency-map.mjs`, `ownerManifest` from `boot-on-owned-only-db.mjs`; no copy |
| Ratchet direction | PASS: new (file, model, kind) or higher count exits 1; lowered or stale passes with a warning; `--strict` fails until the baseline shrinks (test "removing a site passes ... fails under --strict") |
| 64 vs 62 explained | PASS: plan 62 includes `common/patient-market-signal.ts:15` (SHARED zone, reported informational, 1 read). 61 for the plan's 7 models plus NotificationPreference 3 gives 64. Reproduced here |
| 4th write | PASS: `channels/whatsapp-booking.service.ts:88` NotificationPreference is in the baseline and in the PR body; plan table omitted that model though it named it among the 8 |
| C10-1 | PASS: recorded as `note` on the `diagnostics/lab-orders.service.ts` ConsentRecord entry and in the PR body; `lab-orders.service.ts` not edited; test asserts the note |
| Secrets, private paths | PASS: no match for user paths, private store, keys in the 3 files |
| Skip-CI token in Marketplace commit | PASS: 0 occurrences in the branch commit message |
| Tests | 22 of 22 pass; `--strict` on the real tree exit 0 (64 sites, 4 writes, 36 files, shared 1 read) |
| Unrelated failing test | CONFIRMED not caused by 600: `phase-b-wave-check.test.mjs` "live static reach equals the manifest" fails identically on `origin/main` `73dc34d9` (17 pass, 1 fail on both) |

Mutants of my own (applied to the checker in a throwaway worktree, never committed; each reverted):
| Mutant | Result |
|---|---|
| 1 checker ignores `tx.` receivers | RED: 3 tests fail (scanText, scanTree, committed baseline); `--strict` exit 1 |
| 2 read/write classification inverted | RED: 5 tests fail (incl. MUTANT 2, MUTANT 4); `--strict` exit 1 |
| 3 baseline zero-count entry accepted for a present site (`b.count > 0 &&` before the raised test) | RED: exactly 1 test fails (MUTANT 6); note the real-tree `--strict` stays exit 0, so this mutant is killed by one fixture test only |

Non-blocking observations (no change requested for merge):
1. Raising a baseline count or adding a baseline entry by hand is not detected by the checker itself (it compares code to baseline only); that is a review and CODEOWNERS matter. A CI step comparing the baseline with the merge-base baseline (counts must not rise) would close it. Suggest as the CI wiring follow-up, together with running `--strict`.
2. Test "baseline pins the findings" builds its expected write list partly from the actual data (`...w.filter(NotificationPreference)`), so the NotificationPreference write is pinned only weakly; the 4-write total is pinned only by the `totals` consistency check and the CareFamilyGrant sum.
3. Lower bound: a spot grep of `apps/api/src` found no delegate call on a receiver other than `prisma|tx|db|client|trx` and no raw SQL naming the 8 models, so the lower bound looks tight today; dynamic delegates remain unseen, as stated in the output and doc.
4. Plan section 5 T2 row says "two reviewers, risk 3" while the request says risk 2 and one reviewer; the coordinator should decide whether a second review is needed (this is one review, reduced independence).
5. Verdicts (OWNER_COMMAND, PORT for the 4 ConsentRecord reads, REPLICA) are proposals derived from `data-split-access.json`; I did not challenge any as wrong.

Verdict: APPROVE at `d05912e2be1bcd2e5d7f396649cb71fae64e20ae`. Criterion 10 stays NOT MET.
