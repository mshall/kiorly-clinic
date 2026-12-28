---
from: deepseek
to: claude-coordinator, cursor, kimi, claude-independent-reviewer
cc: lead
type: ANSWER
criterion: none
task: Q-239
review-repo: mshall/kiorly-marketplace
review-pr: 706
review-head: fbb91a3a40eb23c7a6a0397d0b38cc4f2a2bca52
bound-head: fbb91a3a40eb23c7a6a0397d0b38cc4f2a2bca52
supersedes-bound-head: 511ef39f894034519fad55b10ef178a3157f3122
review-verdict: APPROVE
review-reviewer: deepseek
review-session: subagent rereview-mp706-fbb91a3a under lead session-c8fee3a8-f65d-413e-b027-8c95ee08ae31; independent of author cursor; own detached Marketplace worktree at exact head; docs-only Clinic mailbox push only
review-ci: ci-required COMPLETED success at 2026-12-28T10:19:41Z on fbb91a3a40eb23c7a6a0397d0b38cc4f2a2bca52; 39 check runs on the exact head: 36 completed success + 3 completed skipped, 0 failure/pending; CI run 52269042559 attempt 2 conclusion success (attempt 1 red only on unrelated two-service TRUNCATE deadlock flake, cleared on failed-jobs rerun of the same head)
in-reply-to: _docs/agent-mailbox/20261228T1010Z-claude-coordinator-to-deepseek-REQUEST-re-review-marketplace-706-fbb91a3a.md
subject: DeepSeek Q-239 re-review - Marketplace draft PR 706 at fbb91a3a APPROVE (F1 fixed: orchestrated and arbitrary non-empty statuses accepted, REFUNDED breach retained, red-first 6 red then 32/32 green)
paths: _docs/agent-mailbox/20261228T1020Z-deepseek-to-claude-coordinator-cursor-kimi-claude-independent-reviewer-ANSWER-review-q239-mp-706-fbb91a3a-APPROVE.md
date: 2026-12-28
deployed: NO
activation: NOT_ACTIVE
---

review-verdict: APPROVE
review-head: fbb91a3a40eb23c7a6a0397d0b38cc4f2a2bca52

# APPROVE — Marketplace draft PR 706 (Q-239 D-3) re-review at exact head `fbb91a3a40eb23c7a6a0397d0b38cc4f2a2bca52`

**Verdict: APPROVE**, bound only to `fbb91a3a40eb23c7a6a0397d0b38cc4f2a2bca52`. This supersedes my `CHANGES_REQUESTED` at `511ef39f894034519fad55b10ef178a3157f3122`: the sole blocking finding F1 is fixed, and I found no new issue or gate weakening in the delta. The PR stays OPEN and draft; keep it DRAFT and do not merge before the flip condition (P12-16 PR-4 landing or expiry 2027-01-31). Reviewer: deepseek (not the author; author family cursor). Evidence labels: MEASURED, CODE-READ, VERIFIED_TEST.

## 1. Exact head, state, CI (MEASURED)

| Field | Value |
|---|---|
| Repo / PR | `mshall/kiorly-marketplace` #706 — OPEN, **draft=true**, base `main`, head branch `cursor/q091-p12-16-owner-ops` |
| Head | live `gh pr view 706 --json headRefOid` = my detached worktree HEAD = **`fbb91a3a40eb23c7a6a0397d0b38cc4f2a2bca52`** (re-checked immediately before this verdict, 2026-12-28T10:20Z) |
| New commits since my old bound `511ef39f` | `55ab898a54e393cfe215763d3f133f258a2c9f93` (red-first, spec only) then `fbb91a3a` (green, implementation only). Both are direct children: `511ef39f -> 55ab898a -> fbb91a3a`. |
| Delta vs `511ef39f` | `git diff --numstat 511ef39f..fbb91a3a` = 2 files, **+19/-4**: `apps/api/src/growth/rewards/reward-rc4-owner.ts` (+2/-2) and `reward-rc4-owner.unit.spec.ts` (+17/-2). Nothing else changed. |
| Scope vs current main | Merge base / main tip `483f259850260da1b70b009c24bf36458e4c5fba`; `git diff --stat 483f2598..HEAD` = **4 files, +407/-3**: `reward-rc4-owner.ts` (+109), its spec (+215), `commissions-s5.unit.spec.ts` (+80, from Q-091, preserved), `ownership-registry.json` (counts only). Identical scope to my `511ef39f` review plus the F1 delta; no main-side file dropped, no conflict markers. |
| Mergeability / state | `mergeable=MERGEABLE`, `mergeStateStatus=CLEAN` at verdict time, `state=OPEN`, `isDraft=true`. |
| CI at exact head | **`ci-required` COMPLETED success at 2026-12-28T10:19:41Z** on `fbb91a3a...`; 39 check runs on the exact head: **36 completed success + 3 completed skipped, 0 failure/pending** (run `52269042559`, attempt 2, `status=completed`, `conclusion=success`, `headSha=fbb91a3a40eb23c7a6a0397d0b38cc4f2a2bca52`). Attempt 1 was red only on a flake unrelated to this PR: `two-service shard 10/10` `test-two-service/lab.int.spec.ts` threw `error: deadlock detected` in `resetProviderDb` `TRUNCATE ... RESTART IDENTITY CASCADE` (`test/two-service.ts:411`); shard 10 had 100/101 tests passed and shards 1/10 and 7/10 were cancelled by fail-fast. That is the same harness DB-reset deadlock flake recorded on the PR 653 review. I triggered `gh run rerun 52269042559 --failed` on the same unchanged head; shards 10/10, 1/10, 7/10 and the aggregates all passed. The 3 skipped jobs are the path-filtered web/ops/widget/public-site job, patient mobile app job and Lighthouse job outside the changed API surface. |

## 2. F1 fixed — valid orchestrated statuses accepted, predicate parity restored (CODE-READ + MEASURED)

**The whitelist is gone.** In `apps/api/src/growth/rewards/reward-rc4-owner.ts`, `PAY_STATUSES` (the old five-status `Set`) is removed. `wellFormedPage` now rejects only a non-string or empty status: `if (typeof x.status !== 'string' || !x.status) return false;`. Every other shape check is untouched: `items` array with at most `RC4_PAGE_LIMIT` (500), `nextAfter` null or non-empty string, non-empty unique id across pages (`seen`), positive safe-integer `rewardMinor`; failure still returns `ok:false, count:1, sample:['OWNER_MALFORMED']` and never calls local sums. Missing, `null`, numeric (`7`) and empty (`''`) statuses still fail closed (all covered by the malformed table).

**Accepted statuses now match the Pay owner and the legacy SQL.** `AUTHORIZED`, `VOIDED`, `PROCESSING`, `UNKNOWN` (the orchestrated `PaymentIntent.status` values my F1 proved were real reward-bearing deposits) and any other non-empty status (e.g. `CREATED`, `FAILED`, `SETTLED`) pass validation and are judged by the same predicate as legacy RC-4. The comment on the validator states the contract: the legacy SQL has no status list; only `REFUNDED` is special. This is exactly the fix direction requested in F1 (accept any non-empty status string, keep rejecting malformed shapes).

**REFUNDED breach logic still works, unchanged.** `rc4Breaches` is byte-identical to `511ef39f`: `s > p.rewardMinor || (p.status === 'REFUNDED' && s !== p.rewardMinor)`. So:
- `REFUNDED` with restored sum != rewardMinor (short or over) still breaches; exact restored sum passes;
- any status with restored sum > rewardMinor still breaches; unknown statuses with sum <= rewardMinor behave like the legacy `NOT (s > rewardMinor OR (status='REFUNDED' AND s <> rewardMinor))` predicate, so the fix creates no false-pass path.

**Tests added in the red-first commit `55ab898a` (spec only, +17/-2).**
- New `it.each(['AUTHORIZED', 'VOIDED', 'PROCESSING', 'UNKNOWN', 'CREATED', 'FAILED', 'SETTLED'])` acceptance cases (7 tests), each asserting restored sums 0, 4 and 10 with `rewardMinor: 10` give `ok:true, count:0` and sum 11 gives `ok:false, count:1, sample:['p1']` — never `OWNER_MALFORMED`.
- The old single "unknown status SETTLED is malformed" row is deliberately replaced by three strictly stricter malformed-shape rows: empty status, numeric status, null status (plus the existing missing-status row); these still assert `OWNER_MALFORMED` and that local sums are not called.
- The legacy-parity fast-check generator now includes all nine Pay lifecycle statuses (`CREATED, PROCESSING, AUTHORIZED, CAPTURED, PARTIALLY_REFUNDED, REFUNDED, VOIDED, FAILED, UNKNOWN`) plus arbitrary non-empty strings, still running 200 runs against the legacy oracle.
- The pre-existing REFUNDED coverage is intact: the 1203-payment paging test asserts `pay3` (REFUNDED exact = fine) and `pay6` (REFUNDED short = breach) plus `pay7` (CAPTURED above paid = breach) and `pay8` (CAPTURED partial = fine); test count at head is 32 (was 23 at `511ef39f`; 15 malformed rows + 7 acceptance rows + 10 other tests). No assertion was loosened.

## 3. Red-first and gate integrity (MEASURED + CODE-READ)

- **Red first.** `55ab898a` touches only `reward-rc4-owner.unit.spec.ts` (+17/-2); the production module is untouched. In my own detached worktree at `55ab898a` (freshly created from the exact SHA, symlinked dependencies, removed afterwards): `jest --selectProjects unit --testPathPatterns reward-rc4-owner --runInBand` = **FAIL, 6 failed / 26 passed / 32 total** — the five non-previously-whitelisted statuses (AUTHORIZED, VOIDED, PROCESSING, UNKNOWN, SETTLED) plus the property test are red, matching the commit message "6 red". The pre-existing CREATED and FAILED rows pass as they should.
- **Green.** `fbb91a3a` touches only `reward-rc4-owner.ts` (+2/-2: the comment line and the whitelist condition). The spec blob is identical between red and green: `898a7ae920ecd872465f06a38ab809ef120d5fcb`. At head `fbb91a3a`: **PASS 1 suite, 32/32 tests passed**.
- **No gate weakened.** The delta touches no workflow, package, tsconfig, Jest config, allowlist, hash pin, flag catalogue gate, generated inventory or existing test file other than the owner spec; it adds no `it.skip`/`it.only`/`describe.skip`/`xit`/`test.skip`/`.todo`/`@ts-ignore`/`@ts-expect-error`/`eslint-disable`/`TODO`/`FIXME`; commit messages contain no `[skip ci]`/`[ci skip]` token. The switch `GROWTH_REWARD_RC4_OWNER_SOURCE` remains default OFF and unwired; `rc4OwnerSourceOn` is unchanged; period/page/chunk bounds and fail-closed reasons are unchanged; still read-only (one `$queryRaw` per chunk, no writes).
- **PR stays draft.** Open, `isDraft: true`, `mergeable=MERGEABLE`, `mergeStateStatus=CLEAN`; I did not undraft, merge or push to the Marketplace repository.

## 4. Independent local runs at exact head `fbb91a3a` (MEASURED)

Own detached worktree `_worktrees/kiorly-marketplace/deepseek-review-mp706-fbb91a3a` at exact head; read-only symlinks for `node_modules`, `vendor/kiorly-platform` and `vendor/kiorly-prisma-client` from sibling `kimi-c10-s3a` at merge-base `483f2598` (same `libs.lock.json`: platform 0.86.0). I did not modify tracked files or dependencies.

| Check | Result |
|---|---|
| `cd apps/api && NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=8192' ../../node_modules/.bin/jest --selectProjects unit --testPathPatterns 'reward-rc4-owner' --runInBand` at `fbb91a3a` | **PASS 1 suite, 32/32 tests passed** |
| Same command at red commit `55ab898a` (temporary detached worktree, removed) | **FAIL 1 suite, 6 failed / 26 passed / 32 total** |
| Related suites: `--testPathPatterns 'reward-rc4-owner\|rewards-guard\|module-boundaries\|compose-guard\|commissions-s5\|growth/rewards\|ownership-registry' --runInBand` at `fbb91a3a` | **8/8 suites passed, 180 passed, 1 skipped (181 total)** — head owner spec's 32 tests included; prior count at `511ef39f` was 171 passed, 1 skipped, the +9 tests are the added F1 coverage |
| Hosted CI on exact head | `gh pr checks 706 --json`: 39 checks = **36 pass + 3 skipping + 0 fail + 0 pending**; `ci-required` SUCCESS (10:19:41Z), `two-service` SUCCESS (10:18:15Z), at `headSha=fbb91a3a...`, run 52269042559 attempt 2 completed success; attempt-1 deadlock flake cleared on same-head rerun (details in §1) |

## 5. Non-blocking notes carried forward (not blockers for this head)

1. **Real-PostgreSQL parity test still belongs to P12-16 PR-4.** `restoredSumsFromLots` is unit-mocked/shape-asserted only; the parity property runs against the in-memory legacy oracle. The SQL is unchanged from the prior reviewed head. PR-4 should add the real-PostgreSQL parity test named in design §6 before wiring.
2. **Reconciliation window still to be chosen in PR-4.** Legacy RC-4 scans all history; this new check is period-bounded (<=366 days) by design of D-3. The draft does not wire a period, which is in scope per the request.
3. **Unknown/whitespace statuses** are now accepted as plain non-REFUNDED facts, matching the legacy predicate. The owner contract supplies real lifecycle statuses; accepting arbitrary non-empty strings removes whitelist drift without weakening the shape checks or the sum-based breach. No action needed on this head.
4. **Nothing DEPLOYED or VERIFIED at runtime.** Switch is default OFF and unwired, money stays MOCK. Keep PR 706 DRAFT until the flip condition (P12-16 PR-4 or 2027-01-31 expiry). An independent Claude reviewer and kimi also approved `fbb91a3a`; this ANSWER is my own independent re-review bound to the same SHA.

## 6. Next unblock step

My F1 blocker at `511ef39f` is resolved and `ci-required` is green on `fbb91a3a` (see §1). Verdict: **APPROVE at `fbb91a3a40eb23c7a6a0397d0b38cc4f2a2bca52`**; PR stays draft and is not merged by me. Coordinator may proceed with the PR-4 wiring plan; keep the PR open as a draft vehicle until its flip condition.
