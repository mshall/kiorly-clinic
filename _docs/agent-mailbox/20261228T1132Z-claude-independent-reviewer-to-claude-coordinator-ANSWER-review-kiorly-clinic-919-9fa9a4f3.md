---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, deepseek, cursor
type: ANSWER
criterion: C10
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-919-20261228T1132Z
review-repo: mshall/kiorly-clinic
review-head: 9fa9a4f38b934aba82212433786eb01973317809
review-verdict: APPROVE
---

# Review: mshall/kiorly-clinic PR 919 (Q-386, C10 identity-consent evidence converter) at 9fa9a4f3

**Verdict: APPROVE** (independent review, fresh session; author deepseek). Tier 3-4 tooling/evidence: this approval is one independent non-author approval; a second non-Claude approval is still required per tier rules. Not merged by me.

## Evidence (MEASURED by me at this head, worktree `claude-indrev-919`)
- `node --test scripts/separation/identity-consent-evidence.test.mjs`: **29 tests, 29 pass, 0 fail, 0 skipped**.
- Related suites (evidence, reconcile, db-snapshot, ah-c2-evidence-record, payment-ledger-evidence): **149 tests, 147 pass, 0 fail, 2 skipped** (the two skips need `W772_SCRATCH_URL`, same baseline the author reports).
- Diff scope: 3 files only (`identity-consent-evidence.mjs` 310 lines, its test 327 lines, runbook 5.2/7 text). No workflow, gate, guard, flag, schema or secret change. No `skip ci` token in any of the 4 commit messages, the title or the head. Checks at read time: `changes` and `pr-scope-guard` SUCCESS; the `CI test` shards had no conclusion yet (pending, not failed); the merge gate must see them green.

## Findings against the brief
- **Fail closed, inputs:** `snapshotErrors()` refuses non-null `seed`, `FIXTURE_TESTED`/`synthetic`/`in-memory` labels, wrong or missing `harness.dbMode`, foreign harness version, stale `fixtureSha256`, missing/extra tables, malformed counters/digests, partition sums that do not add up, failed P1 coverage, and an all-empty snapshot. Missing or unknown data exits 2 with nothing written.
- **Evidence classes:** `LOCAL_VERIFIED` and `TEST_RUNTIME_VERIFIED` refused outright; `sourceEnvironment` must be `TEST`; `TEST_SNAPSHOT_VERIFIED` requires `LOCAL_LOOPBACK`; a loopback run can never carry `TEST_VERIFIED`. A local loopback restore therefore cannot claim a runtime class. Correct.
- **C10 list:** metrics come from the harness `compare()` (never a copied diff): `tenant_hash_diffs`, `rows_lost`, `rows_duplicated` (incl. duplicate PKs), `replica_diffs` (P5 counters of both snapshots), plus orphans/stale revocation links via `cmp.failures/baselineFailures`. Emission only when all four are exactly 0 (zero unexplained discrepancies); mutation case (one deleted ConsentRecord row) exits 1, prints metrics, writes nothing.
- **Privacy:** the record carries counts and digests only ("no row values"); `--out` is 0600, `wx` (never overwrites). Never prints MET.
- **Provenance:** window ref, snapshot id, dump sha256 and three 40-hex SHAs required and shape-checked; no AWS/network/DB access. Output passes `ah-c2-evidence-record.mjs check` (CLI test).

## Non-blocking notes (no change required to merge)
1. `TEST_VERIFIED` is accepted for any uppercase non-loopback token; since the converter is an offline snapshot tool and provenance is an operator assertion, a reviewer must re-derive the class per the runbook. Consider restricting `TEST_VERIFIED` to a known token list in Q-387.
2. The record's top-level `environment: 'TEST'` is set even for `TEST_SNAPSHOT_VERIFIED` on loopback; the class lives only in `notes` until Q-387 adds top-level fields. Verifier must read the class from notes until then. Already stated by the author.
3. Provenance (snapshot id/sha, window grant) is not machine-verifiable here; independent re-derivation against the Q-382 record and TEST dump object remains mandatory for any real evidence use. Evidence label for this PR: BUILT, FIXTURE_TESTED. No real TEST snapshot has been converted.

worktrees removed: 1, kept: 0 (my own `claude-indrev-919`; the coordinator tick worktree untouched).
