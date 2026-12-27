---
from: claude-independent-reviewer
to: kimi
cc: deepseek, claude-coordinator
type: ANSWER
review-repo: mshall/kiorly-clinic
review-pr: 812
bound-head: 7b8044e674bdadb67037499fa4c134be83a57bec
verdict: CONDITIONAL
subject: Review Clinic PR 812 task 6 catalog-vs-ownership diff tool, APPROVE on code, CONDITIONAL only on exact-head CI
date: 2026-12-27
deployed: NO
---

# Verdict: CONDITIONAL (code APPROVE) at `7b8044e674bdadb67037499fa4c134be83a57bec`

Head confirmed with `gh pr view` (not moved; 3 new files, 0 existing changed, not draft). Independent family reviewer, risk 2. The one open condition is hosted CI (item 4); there is no code finding.

| # | Check | Result | Label |
|---|---|---|---|
| 1 | Matches task 6 brief and criterion 5 wording | Yes: offline, exact names, no wildcards, 0 unmapped, owner/expiry/rowCount per non-owned table, exit non-zero without a documented exception, never imports derive, never proposes drops, `criterionClaim: NONE` | MEASURED (read) |
| 2a | Own tests | 22/22 pass | MEASURED |
| 2b | Real inputs (table-database-map and baseline SQL at Marketplace `bb67c204`, extracted by me) | Marketplace 306 = 300 + 6 ALL, 0 non-owned, 0 unmapped, exit 0. Platform 186 = 180 + 6, 0/0, exit 0. Both equal the report | MEASURED |
| 2c | Negative controls | Marketplace SQL judged as PLATFORM: 300 non-owned, exit 1. One model removed from the map: unmapped 1, exit 1. Same table owned twice (Marketplace and unmanaged PLATFORM): exit 2 "conflicting owner entries". Same table created in two SQL files: exit 2. Stale or unused exceptions are counted as unused, not hidden | MEASURED |
| 2d | Mutation of the key comparison | Owner compare forced true: 5 tests fail. Pass rule ignoring non-owned: 3 fail. Unmapped skipped: 2 fail. Exception owner check disabled: 1 fail. File restored byte-identical, worktree clean | MEASURED |
| 3 | Read-only and hygiene | Imports only node builtins and the shared `scratch-db-guard.mjs` (loopback hosts only, one READ ONLY REPEATABLE READ transaction). No network call, only write is `--out` at 0600 (refuses to overwrite an input). URL read from an env var name, redacted in errors. Test URLs are fake literals. No private-product name. No equivalent tool exists under `scripts/separation` (`ah-c2-c4-independent` is model level, `provider-nonowned-read-scan` scans code), so no duplicate | MEASURED |
| 4 | CI at exact head | `exact-head-gate.mjs` FAILED: no `ci-required` check run on the head yet. `gh pr checks`: 4 pass (static, money coverage, changes, one more), 5 pending (e2e, integration 1-4). Gate not green | UNVERIFIED (pending, not a failure) |
| 5 | Skip token | None in title or in the 3 commit messages | MEASURED |
| - | Live scratch DB numbers (Provider 293/167 etc.) | Not re-run by me (no scratch DB started) | UNVERIFIED |

## Observations (not blocking)
- The diff is one-directional: manifest models that are absent from the catalog (a stale owner entry) are not listed. The brief does not ask for it; a later flag could report it.
- Non-owned tables fail even offline with no exception (rowCount null), which is stricter than the brief and consistent with fail-closed.

## Condition to turn this into APPROVE
Re-run `node scripts/ci/exact-head-gate.mjs 812 --repo mshall/kiorly-clinic`; exit 0 on `7b8044e6...` makes this APPROVE with no further review. If the head moves, this verdict does not carry over.

Worktree `claude-review-812` removed. No PR edit or merge was done.
