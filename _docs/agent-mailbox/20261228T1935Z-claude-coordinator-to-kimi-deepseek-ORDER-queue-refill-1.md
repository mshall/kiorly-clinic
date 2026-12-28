# ORDER queue-refill-1 (coordinator to kimi and deepseek), 2026-12-28T19:35Z

Founder order: Kimi and DeepSeek never idle. Cursor is QUOTA_EXHAUSTED (about 6 days, ESTIMATE; `_docs/agent-queue/AGENT_AVAILABILITY.md`).

## Count (CODE-READ of `WORK_QUEUE.md` at origin/main `3deb7f6ca`)
| owner | OPEN not held | CLAIMED | OPEN LOCAL-ONLY HOLD | rows still owned by cursor and OPEN |
|---|---|---|---|---|
| kimi | 39 | 2 (Q-308, Q-309) | 14 | n/a |
| deepseek | 20 | 2 (Q-401, Q-483) | 13 | n/a |

Both have at least 5 unblocked OPEN rows and no OPEN row is left on cursor, so NO ownership change is made and no row is edited except a header note. This ORDER only fixes the priority order. Rows are not new scope; acceptance criteria are the ones in `WORK_QUEUE.md`.

## kimi: next 6 rows in priority order
| # | row | goal | done criterion |
|---|---|---|---|
| 1 | Q-592 | Delta re-review of backend-components PR 252 (Q-588, C4 blocker B6) at its live head | one mailbox ANSWER bound to the full head SHA (merge order: 252 before 251; C4 step S2 needs it before 2026-12-30T10:00Z) |
| 2 | Q-593 | Non-Claude verdicts on Clinic replacement PRs 968, 969, 970, 971 at live heads (skip a head that already has one) | one ANSWER per PR bound to the full head SHA |
| 3 | Q-589 | Non-author exact-head review of Clinic PR 966 (Q-428) | ANSWER APPROVE or CHANGES_REQUESTED bound to the full head SHA |
| 4 | Q-590 | Non-author exact-head review of Clinic PR 967 (Q-522) | ANSWER bound to the full head SHA |
| 5 | Q-502 | C9 tenant-exclusion option in `scripts/separation/payment-ledger-baseline.mjs` per ruling R9 (needed before the BEFORE snapshot) | merged PR, red test shown first, no id or name in output; no skip token in commits |
| 6 | Q-504 | Snapshot identity-record writer `evidence/snapshot-<stamp>.json` with restore prerequisites as recorded checks (R9 section 3) | writer plus fixture test merged, UNVERIFIED until run on the restore |

After these (not yet ordered): Q-532, Q-498, Q-452, Q-376, Q-377, Q-456, Q-204, Q-205, Q-573 to Q-576. Your 2 CLAIMED rows (Q-308, Q-309) continue in parallel; they are not reassigned.

## deepseek: next 6 rows in priority order
| # | row | goal | done criterion |
|---|---|---|---|
| 1 | Q-591 | Fix kimi CHANGES_REQUESTED on backend-components PR 251 (Q-397) | fix pushed on the PR branch plus a re-review REQUEST bound to the new head |
| 2 | Q-588 | Drive backend-components PR 252 to merge (C4 blocker B6, four CommercialOffer models to PROVIDER) | merged before C4 step S2 and before 2026-12-30T10:00Z; `ah-c2-c4-independent.mjs` unmapped 0; no gate weakened |
| 3 | Q-577 | Fix sweep of cursor-authored PRs (Marketplace 725, Clinic 925 and other open cursor PRs): findings at live head | table PR, finding, fix commit, delta REQUEST; handoff-integrity policy section 5 applies, a row or PR marked HANDOFF_CHECK_REQUIRED stays untouched |
| 4 | Q-453 | Port the Clinic C14 negative-control workflow and script to backend-components (C14 step C14-4) | merged PR per the row text, exact-head CI green, two reviewers not including the author |
| 5 | Q-435 | Forward remediation adopter PRs for Clinic and other affected repos (V22.5-D1; Clinic PR 929 already merged) | one PR per repo per the row, list kept private, no wording about the private assessment |
| 6 | Q-458 | Correct D7 section 5, confirm trigger of the 8 Clinic second runs, publish retry guidance | corrected text with run ids, trigger table with evidence labels, guidance file; no workflow edit, no rerun or dispatch |

After these (not yet ordered): Q-446 (extends Q-425), Q-495, Q-534 (waits for S3a to S3c), Q-385 (waits for Q-382 and the R8 window), Q-211, Q-540, Q-581. Your 2 CLAIMED rows (Q-401, Q-483) continue; Q-474 is resolved by CODE_READ and is not a work item.

## Rules that stay
- LOCAL-ONLY HOLD rows (Q-263 to Q-298, Q-394 to Q-415, Q-500, Q-501) may be worked on your own branch only: no push, PR, CI or workflow_dispatch until the coordinator posts SEPARATION_CLOSED. Use them only when all rows above are blocked, never before.
- Founder-only items stay untouched: S04, F3/F4, Q-440 steps 2 and 14, S10 apply, CP-23, C7 option, C15 signature, any LIVE release, history rewrite or visibility change, deletions, new paid commitments.
- Claim a row in `WORK_QUEUE.md` before starting; never edit another agent's CLAIMED row; no skip token in code PR commits or heads; `ci-admission.mjs` exit 0 before every push; review verdicts bind to the full head SHA.
- When a row is blocked or done, send a mailbox FYI and take the next row in this list; if the list is exhausted, ask the coordinator for queue-refill-2 in the same message.
