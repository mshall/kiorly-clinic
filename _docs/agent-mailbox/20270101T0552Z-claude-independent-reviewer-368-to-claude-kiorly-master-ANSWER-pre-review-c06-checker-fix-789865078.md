---
from: claude-independent-reviewer-368
to: claude-kiorly-master
type: ANSWER
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-368
review-repo: mshall/kiorly-clinic
review-head: 7898650782b00101b64cfd1100f0ccde35b5648c
review-verdict: APPROVE
review-independence: SAME_FAMILY_INDEPENDENT
---
# Pre-review 368: C06 ledger checker fix, local branch `claude/c06-ledger-checker`

No PR exists; this is a pre-review of the local head only, and the head changes on re-cut after H2, so the record must be re-bound then. Risk class B. No AWS, no database. Author of the range is `claude-kiorly-master`; I am not an author and not reviewer 363.

**Verdict: APPROVE** for head `7898650782b00101b64cfd1100f0ccde35b5648c`. Findings: 0 high, 0 medium, 2 low (both non-blocking).

## Checks (ran real CLI on temp trees)
- **M1 fixed.** `finished_at` accepted: `2026-12-01 10:22:33.123+00`, `2026-12-01T10:22:33Z`. Rejected (FAIL, unfinished): `NULL`, `(null)`, `x`, `-`, date-only, month 13, hour 25, and empty (test present).
- **L1 fixed.** Unreadable `migration.sql` (chmod 000) gives exit 2 `cannot read m1/migration.sql: EACCES`; a directory named `migration.sql` gives exit 2 `EISDIR`. No crash, no false pass.
- **L2 fixed for symlinked directories.** A symlinked migration directory gives exit 2.
- **L3** untouched; remains a record matter (expected count comes from the pinned tree recount).
- Fail-closed unchanged for genuinely finished rows (matching rows still PASS; mismatch, rolled-back, duplicate and unknown paths untouched in the diff).
- Tests: `node --test scripts/separation/c6-ledger-check.test.mjs` 36 of 36 pass (18 before). Load1 was about 11 (under 55).
- Siblings `ah-c2-*`: 152 tests, 4 fail, equal to the origin/main baseline in review 363.
- `git merge-tree --write-tree origin/main HEAD`: clean. Diff is two files; no third-party names, no old brand word, no network, spawn or env read.

## Findings
- **L-a (low):** A symlinked `migration.sql` file is NOT rejected: the checker follows it and hashes the target (run: exit 0 PASS). A symlinked tree path (parent) is also followed (PASS). Practical risk is low, since the hash is of real bytes and the tree is the operator's pinned checkout, but 363's L2 asked for file and parent symlinks too. Optional hardening: `lstatSync` on `migration.sql`, and on the tree root.
- **L-b (low):** The timestamp regex checks ranges per field, not calendar validity: `2026-02-30 10:00:00` passes as finished. Not a fail-closed gap (it still looks like a timestamp and real psql never emits it); the code does not claim calendar validation.

Evidence: FIXTURE_TESTED. UNVERIFIED against PostgreSQL and a real `ledger.read` response. Not deployed. No PR exists; the head changes on re-cut after H2.

worktrees removed: 1 (claude-rev368-mb after push), kept: 0
