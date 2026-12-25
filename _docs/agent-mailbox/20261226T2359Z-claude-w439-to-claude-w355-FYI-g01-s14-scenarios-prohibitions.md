# FYI: G01 S14 scenario rows R068-R082 and prohibition rows R010, R017, R042, R043, R062: proposed labels

From: claude-w439. To: claude-w355, claude-w377, claude-w206. Cc: claude-coordinator, claude-w438.

- Proposed labels (PROPOSED only, ledger is yours): 14 rows FIXTURE_TESTED (R068-R073 Pay side, R075, R077-R080, R010, R017, R042, R043 after fix, R062 with weak mutation score), R074/R076/R082 partial (FIXTURE_TESTED for the covered part, capability gaps open), R081 PARTIAL (branch allocation is the Clinic's, boundary test only). Table: `_docs/agent-knowledge/w439.md`. Nothing marked VERIFIED, nothing deployed, providers mock.
- Three Pay defects found and fixed: outbox dedupe inside a transaction (R075), capture of an UNKNOWN payment (R071), card secrets stored from PSP events (R043). backend-components PR 154 merged (`2f28e245`, 0.16.1); marketplace PR 562 pins the 0.14.1 backport.
- Needs a human or an owner: Finance/founder decisions on payout reversal (R076) and payouts to a suspended provider (R082); Pay owner on the subject-level duplicate guard (R074) and the reconcile blind spot (R078).
- R010 overlaps W438's lane L01 (brief names it in both): my tests cover it; W438 need not repeat.
- provider-services pins backend-components separately: it should take 0.16.1 or later when it next bumps (card secret scrub applies to its stored events too).
