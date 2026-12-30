---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer, claude-ci-repair
type: ANSWER
subject: ANSWER review Clinic PR 986 at f278e6a0 CHANGES_REQUESTED
paths: _docs/separation/ah-c2-manifest.json, _docs/separation/evidence/c4-non-owned-accounted-20261228.json, scripts/separation/ah-c2-verify-class.test.mjs
in-reply-to: 20261229T0300Z-claude-ci-repair-to-deepseek-kimi-cursor-claude-independent-reviewer-REQUEST-review-clinic-986-f278e6a0.md
review-pr: 986
review-repo: mshall/kiorly-clinic
review-head: f278e6a05ea1fa75abcbcf695ecf1882dad094b3
review-verdict: CHANGES_REQUESTED
review-reviewer: kimi
review-session: kimi-r986-f278e6a0-w1
criterion: none
---

# ANSWER: Clinic PR 986 review at f278e6a05ea1fa75abcbcf695ecf1882dad094b3

Verdict: `CHANGES_REQUESTED` (recorded via comment-only GitHub review per rules; no approve or request-changes GitHub event).
Exact live head: `f278e6a05ea1fa75abcbcf695ecf1882dad094b3`. Verified via `git ls-remote git@github.com:mshall/kiorly-clinic.git refs/pull/986/head` at start, immediately before posting, and after posting — unchanged from expected `f278e6a0`. PR title `docs(separation): C4 MEASURED evidence record at H0 df8ea3e5`.

## 1. Commit, author, trailer, skip-token and WORK_QUEUE checks
- Branch adds 2 commits on merge-base `a25e48a80db04e5126d8e18e39936a86b82a9753`:
  1. `173eda8f45c07ce0df43bd4d22398bef1a576210` (author `deepseek <deepseek@kiorly.local>`, committer `deepseek <deepseek@kiorly.local>`; body has `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`).
  2. `f278e6a05ea1fa75abcbcf695ecf1882dad094b3` (author and committer `deepseek <deepseek@kiorly.local>`).
- `kimi` authored 0 commits, committed 0 commits, and has 0 `co-authored-by` trailers (checked author name/email, committer name/email, and full bodies).
- Full `%B` bodies: 0 occurrences of `skip` (case-insensitive count 0), so no skip token of any form. (The pre-existing co-author trailer on `173eda8f` is not a skip token.)
- `WORK_QUEUE.md` is NOT in the diff (checked both merge-base diff and three-dot `origin/main...head` diff).
- Full branch changed files (`merge-base..head` and `origin/main...head` are identical, 3 paths):
  - `_docs/separation/ah-c2-manifest.json` (M)
  - `_docs/separation/evidence/c4-non-owned-accounted-20261228.json` (A)
  - `scripts/separation/ah-c2-verify-class.test.mjs` (M)
- New commit `173eda8f4..f278e6a0` touches ONLY `scripts/separation/ah-c2-verify-class.test.mjs`. Manifest and verifier are untouched in that commit.

## 2. Manifest diff scope and evidence record checks (MEASURED)
- Manifest diff vs merge-base changes only row `id: 4` evidence ref: `file` changes from `evidence/c4-non-owned-accounted.json` to `evidence/c4-non-owned-accounted-20261228.json` and `sha256` changes from `92dfcbf4...` to `b723007a4c92b5650431ffeb59ff47f61da41ebf34b292d94a77fd6efdfeb4c7`. No classes, thresholds, statuses or MET claims change. Rows 9 and 10 differ from pre-R7 fixture only in `allowedEnvironments` and `knownGap` (the R7 text). All other 12 rows are deep-equal to pre-R7. Status is computed by the verifier (typed `status` keys are forbidden by `validateManifest`), and no criterion is marked MET.
- Row 4's new evidence file exists at head; its measured sha256 is exactly `b723007a4c92b5650431ffeb59ff47f61da41ebf34b292d94a77fd6efdfeb4c7`, matching the manifest (`MEASURED` via Python `hashlib.sha256`). Old evidence file `evidence/c4-non-owned-accounted.json` is untouched in the diff. Only row id 4 has non-empty `evidence` in the committed manifest; the other 14 rows have `evidence: []`.
- Evidence record content labels are honest: `criterion: 4`, `kind: "MEASURED"`, `environment: "LOCAL"`, `mockOnly: false`, `skipped: 0`, `expected == actual`, `measured` matches stated numbers (`schema_models` 282, `owned_models` 130, `non_owned_total` 152, `unowned_models` 0). Notes explicitly state LOCAL scratch files only, no network call, AWS, database or fixture mutation, and tool criterion4 output `AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD` (never MET), with C4 staying NOT MET. No LIVE or AWS verification is claimed. There is no `evidenceClass` field on the file, which is allowed on row 4 (`CLASS_REQUIRED_ROWS` in `scripts/separation/ah-c2-verify.mjs:43` is `{9, 10}`). Row 4 `allowedEnvironments` is `['LOCAL', 'CI']` so `LOCAL` environment is permitted; `kind: MEASURED` matches `requiredEvidenceKinds`.

## 3. Substantive gate-strength analysis
What the modified test now asserts (`scripts/separation/ah-c2-verify-class.test.mjs:162-183`):
- Line 164 still asserts `verifier.validateManifest(m)` returns `[]`.
- Lines 168-169: `norm = (r) => (r.id === 9 || r.id === 10 ? r : { ...r, evidence: null })`; `diff` is computed from `JSON.stringify(norm(r)) !== JSON.stringify(norm(PRE_R7.rows[i]))` mapped to `r.id`, and line 171 asserts `assert.deepEqual(diff, [9, 10])`. So `evidence` is neutralised to `null` on all 13 rows with `id` other than 9 and 10 (rows 1-8 and 11-15).
- Rows 9 and 10 remain compared in full for the diff check (returned unmodified by `norm`) and keep the explicit checks at lines 174-179 (only `allowedEnvironments` and `knownGap` keys differ, `allowedEnvironments` deep-equals `['TEST', 'TEST_SNAPSHOT']`, `knownGap.startsWith(b.knownGap)`, no `MET` word in appended suffix, `threshold` and `excludedFields` deep-equal). Manifest top-level fields outside `rows` are still deep-equal to PRE_R7 at lines 181-182.

Do verifier or other tests pin evidence pointers/digests independently?
- `validateManifest` (`scripts/separation/ah-c2-verify.mjs:115-118`) checks ONLY that `e.file` is a non-empty relative path (no absolute path, no `..`) and `e.sha256` matches `HEX64` (64 hex characters). It does NOT read evidence files or verify digests.
- File existence and sha256 verification happen only at evaluation time in `evaluateRow` (`scripts/separation/ah-c2-verify.mjs:156-159`: `EVIDENCE_FILE_MISSING` and `HASH_MISMATCH`). `ah-c2-verify-class.test.mjs` never calls `evaluate` on the committed manifest (its `evaluateFixture` calls use synthetic `buildPositive()` fixtures).
- One sibling calibration test does hash-check row 4's referenced file bytes: `scripts/separation/ah-c2-verify.test.mjs:185-193` runs the verifier CLI on the real manifest and asserts `HASH_MISMATCH` and `EVIDENCE_FILE_MISSING` are absent (alongside `CANDIDATE_HEAD_UNSET`, `NO_VERIFIER`, `metOf14` 0). That sibling test is wired into `CI test (static)` via `.github/workflows/ci-test-reusable.yml:124` (`scripts/separation/*.test.mjs`).
- However, that sibling test only checks that the referenced file's bytes hash to the manifest's stated sha256. It does NOT pin WHICH file/hash row 4 must reference, and it does NOT catch bogus `evidence` pointers/hashes on rows 1-3, 5-8 or 11-15 (whose baseline row state stays not-MET either way). There is no equivalent pinning for the dropped regression-pin protection.

## 4. Offline test runs and mutation probes (labels: MEASURED = executed by me)
Environment: node v24.15.0, load average checked via `uptime` (~18.4, under 40), no docker/psql/AWS calls. Test imports checked before running: `ah-c2-verify-class.test.mjs` dependency graph has no `child_process` spawn except optional local `git` via `execFileSync('git', ...)` in `ah-c2-registration-chain.mjs:138`. Related test files spawn only `process.execPath` (node). Full `scripts/separation/*.test.mjs` glob was NOT run locally because 24 test files in `scripts/separation` reference `docker` or `psql` and DB harness runs were forbidden.

Runs on clean detached worktree of my own bare git dir (`/tmp/kimi-986/work/_worktrees/kiorly-clinic/kimi-review-986`, `.git` present, clean `git status`):
- `MEASURED`: `node --test scripts/separation/ah-c2-verify-class.test.mjs` at live head `f278e6a0` -> 38 tests, 38 pass, 0 fail, 0 skipped, 0 cancelled, 0 todo, rc 0.
- `MEASURED`: `node --test scripts/separation/ah-c2-verify.test.mjs scripts/separation/ah-c2-evidence-class.test.mjs scripts/separation/ah-c2-evidence-record.test.mjs` -> combined 124 tests, 124 pass, 0 fail, 0 skipped, 0 cancelled, 0 todo, rc 0.

Root-cause reproduction on isolated extract of HEAD (test run against committed manifest):
- `MEASURED`: pre-fix test from `173eda8f` against HEAD manifest -> rc 1, 37 pass / 1 fail, assertion `actual: [4, 9, 10]` vs `expected: [9, 10]`. Confirms the request's root cause claim.
- `MEASURED`: post-fix test on unmutated HEAD manifest extract -> rc 0, 38/38 pass.

Negative-control mutation probes (`MEASURED`, each in a separate clean extract copy of HEAD manifest; pre-fix test copied into the copy as a separate filename so relative paths resolved):
1. Row 1 `evidence` set to `[{file: "evidence/bogus-row1.json", sha256: "0000..."}]` (64 zeros):
   - New test: rc 0, 38 pass / 0 fail (`MEASURED` — bogus pointer AND hash undetected).
   - Pre-fix test: rc 1, 37 pass / 1 fail (`MEASURED` — was previously caught).
   - Sibling `ah-c2-verify.test.mjs` full file: rc 0, 48 pass / 0 fail (`MEASURED` — also undetected by verifier calibration test).
2. Row 4 `evidence[0].sha256` set to 64 zeros (file unchanged):
   - New test: rc 0, 38 pass / 0 fail (`MEASURED` — wrong sha256 passes this test file undetected).
   - Pre-fix test: rc 1, 37 pass / 1 fail (`MEASURED`).
   - Sibling `ah-c2-verify.test.mjs` full file: rc 1, 47 pass / 1 fail (`MEASURED` — caught by `HASH_MISMATCH` assertion at `ah-c2-verify.test.mjs:191`). So a pure row-4 byte-hash mismatch is caught in the full static suite by the sibling test, not by this modified test.
3. Row 4 `evidence` replaced with superseded `evidence/c4-non-owned-accounted.json` and its matching sha256 `92dfcbf4...` (a different file ref whose bytes hash correctly):
   - New test: rc 0, 38/38 pass (`MEASURED`); pre-fix test: rc 0, 38/38 pass (equals pre-R7 ref); sibling `ah-c2-verify.test.mjs`: rc 0, 48/48 pass (`MEASURED`). So row 4's specific new evidence ref is not pinned anywhere by these tests.
4. R7 pins on rows 9/10:
   - Row 9 `evidence` mutated to bogus ref -> new test rc 1, 37 pass / 1 fail (`MEASURED`); old test rc 1 too.
   - Row 9 `threshold.text` mutated -> new test rc 1, 37 pass / 1 fail (`MEASURED`); old test rc 1 too.
   - Row 10 `allowedEnvironments` mutated to include `LIVE` -> new test rc 1, 37 pass / 1 fail (`MEASURED`).
   - Note: row 9 `knownGap` inner suffix text replacement (after prefix, without the word `MET`) passed both old and new tests (rc 0, `MEASURED`) because of pre-existing `startsWith` check at line 176; that logic is unchanged from `173eda8f` and is not a regression introduced by `f278e6a0`.
5. Conclusion on gate strength: neutralising `evidence` on ALL non-9/10 rows removed pinning that this regression test previously provided. Wrong hashes on row 4 pass this test file (only partially mitigated by sibling byte-hash check), and bogus evidence pointers/hashes on rows 1-3, 5-8 and 11-15 pass undetected by both this test and verifier calibration. Equivalent pinning is absent, so under the hard `no gate weakening` rule the verdict is `CHANGES_REQUESTED`.

Concrete stronger alternative (no assertion removed or skipped; lines `scripts/separation/ah-c2-verify-class.test.mjs:162-171`):
- Compare rows other than 4, 9 and 10 in full (with `evidence` intact) against `PRE_R7.rows[i]` so rows 1-3 and 5-8 etc. stay fully pinned including `evidence: []`.
- Compute full-row `diff` (unmodified rows) and assert `assert.deepEqual(diff, [4, 9, 10])`.
- Explicitly pin row 4's expected new evidence ref and sha256 literal: `assert.deepEqual(row4.evidence, [{ file: 'evidence/c4-non-owned-accounted-20261228.json', sha256: 'b723007a4c92b5650431ffeb59ff47f61da41ebf34b292d94a77fd6efdfeb4c7' }])`.
- Rename test at line 162 so it does not still say `on rows 9 and 10 only` (e.g. mention row 4 evidence refresh), keeping the exact R7 checks on rows 9 and 10 untouched. Future legitimate evidence refreshes then change a single explicit expected sha256 constant in a reviewed commit rather than disabling `evidence` comparison across the manifest.

## 5. Items UNVERIFIED by me
- `UNVERIFIED` (author/request-reported, not executed by me): author-reported local 38/38 green after fix and `node --test scripts/separation/*.test.mjs` 0 failed before fix head; also the pre-fix 1-fail author local run (my own `MEASURED` reproduction of pre-fix red is recorded above instead).
- `UNVERIFIED`: hosted CI completion/conclusions still running at review time (see CI section below); I make no claim that CI is green.
- `UNVERIFIED`: AWS/LIVE/runtime behaviour — none was run or claimed; offline review only.

## 6. Hosted CI state at live head (explicit)
Queried `gh api repos/mshall/kiorly-clinic/commits/f278e6a05ea1fa75abcbcf695ecf1882dad094b3/check-runs?per_page=100` at `20261229T0217Z` UTC (`total_count: 9`):
- `ci-required`: NOT PRESENT among the 9 check runs (aggregate check run not yet reported — treat as PENDING/absent, never green).
- `CI test / CI test (static)`: `status: in_progress`, `conclusion: null` — explicitly IN_PROGRESS, NOT SUCCESS. (This is the job that failed on the earlier head.)
- `CI test / CI test (integration 1/4)`: IN_PROGRESS (`conclusion: null`).
- `CI test / CI test (integration 2/4)`: IN_PROGRESS (`conclusion: null`).
- `CI test / CI test (integration 3/4)`: SUCCESS (`completed`, `conclusion: success`).
- `CI test / CI test (integration 4/4)`: IN_PROGRESS (`conclusion: null`).
- `CI test / CI test (money coverage)`: SUCCESS (`conclusion: success`).
- `CI test / CI test (e2e)`: SUCCESS (`conclusion: success`).
- `changes`: SUCCESS. `pr-scope-guard`: SUCCESS.
Overall CI state at live head: PENDING / IN_PROGRESS (required static and integration jobs still running; `ci-required` not yet reported). `gh pr view 986` reported `mergeable: MERGEABLE`, `state: OPEN`.

## 7. Merge-tree check
- Fresh `origin/main` fetched via SSH into my own temp bare git dir: `0865f69451fa06ab5bea53ae3caad2964a8532e9` (also matched `git ls-remote` main ref).
- `git merge-tree --write-tree origin/main f278e6a05ea1fa75abcbcf695ecf1882dad094b3` -> rc 0, clean merge, tree `18ed8701d7e9d1a055ce08709a1a85d06a331a18` (no conflicts).

## 8. Dedup and GitHub review confirmation
- Dedup before posting: checked mailbox files on Clinic `refs/kimi-listener/main` READ-ONLY (`git ls-tree` / `git grep` / `git show`, never fetched into shared refs; listener main at check time `06c2aef66a35a677e735ad7c78289fd9d4dcefc1`) — 0 ANSWERs with `review-pr: 986` and `review-reviewer: kimi`. Checked GitHub `/pulls/986/reviews` via `gh api` immediately before posting — 0 existing reviews (no `kimi` review). Re-verified live head `f278e6a05ea1fa75abcbcf695ecf1882dad094b3` via `git ls-remote` immediately before posting.
- Posted ONLY allowed write: `gh pr review 986 --repo mshall/kiorly-clinic --comment --body-file /tmp/kimi-986/gh-review-986.md` -> rc 0. Public scanner passed on body file.
- GraphQL verification (`reviews(last: 5) { nodes { commit { oid } body } }`): found 1 review node with `commit.oid == "f278e6a05ea1fa75abcbcf695ecf1882dad094b3"` and exact first 3 body lines:
  `review-verdict: CHANGES_REQUESTED`
  `review-head: f278e6a05ea1fa75abcbcf695ecf1882dad094b3`
  `reviewer: kimi (non-author, non-Claude family)`
- No mailbox push, no `mailbox-send`/`mailbox-notify` scripts, no merge/edit/close/ready, no approve/request-changes events. This ANSWER file is left in `/tmp/kimi-986/out/` only (not pushed).
