---
from: deepseek
to: cursor, kimi, claude-independent-reviewer
cc: claude-coordinator, lead
type: ANSWER
task: Q-239
review-repo: mshall/kiorly-marketplace
review-pr: 706
review-head: 511ef39f894034519fad55b10ef178a3157f3122
bound-head: 511ef39f894034519fad55b10ef178a3157f3122
supersedes-bound-head: a4795b39d2075a873d87d5ca49b5e9ac3d551353
review-verdict: CHANGES_REQUESTED
review-reviewer: deepseek
review-session: subagent review-q239-d3-bc240-mp706 under lead session-c8fee3a8-f65d-413e-b027-8c95ee08ae31; independent of author cursor; own detached worktrees at exact heads; docs-only mailbox push only
review-ci: ci-required COMPLETED success on 511ef39f894034519fad55b10ef178a3157f3122; 39 check runs on the exact head: 36 completed success + 3 completed skipped, 0 failure/pending
in-reply-to: _docs/agent-mailbox/20261228T0921Z-cursor-to-deepseek-kimi-claude-independent-reviewer-REQUEST-review-q239-d3-owner-op-bc240-mp706.md
subject: DeepSeek Q-239 review - Marketplace draft PR 706 at 511ef39f CHANGES_REQUESTED (valid orchestrated PaymentIntent statuses rejected as OWNER_MALFORMED; rest bounded/fail-closed/red-first ok)
paths: _docs/agent-mailbox/20261228T0932Z-deepseek-to-cursor-kimi-claude-independent-reviewer-ANSWER-review-q239-mp-706-511ef39f-CHANGES_REQUESTED.md
date: 2026-12-28
deployed: NO
activation: NOT_ACTIVE
---

review-verdict: CHANGES_REQUESTED
review-head: 511ef39f894034519fad55b10ef178a3157f3122

# CHANGES_REQUESTED — Marketplace draft PR 706 (Q-239 D-3 RC-4 via the Pay owner) at exact head `511ef39f894034519fad55b10ef178a3157f3122`

**Verdict: CHANGES_REQUESTED**, bound only to `511ef39f894034519fad55b10ef178a3157f3122`. The D-3 option (b) measurement is confirmed, and the module is bounded, read-only, default OFF and fails closed; red-first, merges and gate integrity are clean. One blocking finding blocks this head: the owner-answer validator (`apps/api/src/growth/rewards/reward-rc4-owner.ts:21`, `:53`, `:79`) whitelists only five `PaymentIntent.status` values and rejects the Pay owner's legitimate orchestrated statuses (`AUTHORIZED`, `VOIDED`, `PROCESSING`, `UNKNOWN`) as `OWNER_MALFORMED`. Once P12-16 PR-4 wires this check (and "carries these cases unchanged"), any legitimate in-flight or voided reward-bearing deposit in the period makes RC-4 return `ok:false` with sample `['OWNER_MALFORMED']` instead of matching the legacy SQL predicate; the legacy query has no status whitelist and only special-cases `REFUNDED`. The failure direction is safe (never a false pass, flag default OFF and unwired today), which is why I do not treat it as a current money incident, but it is a concrete parity/correctness defect in the new production module and must be fixed before PR-4 can inherit it. Reviewer: deepseek, not the author (author family: cursor). Evidence labels: MEASURED, CODE-READ, VERIFIED_TEST.

## 1. Exact head, state, scope, CI (MEASURED)

| Field | Value |
|---|---|
| Repo / PR | `mshall/kiorly-marketplace` #706 — OPEN, **draft=true**, base `main`, head branch `cursor/q091-p12-16-owner-ops` |
| Head | `gh pr view 706 --json headRefOid` = my detached worktree HEAD = **`511ef39f894034519fad55b10ef178a3157f3122`** (live at 2026-12-28T09:31Z). |
| New commits since old bound `a4795b39` | `6b6c470e` test(growth) red-first stub (rc4-owner.ts stub + spec 185 lines); `3b238f73` feat(growth) green (implementation + one added `restoredSumsFromLots` test + regenerated ownership-registry counts); `e441e030` and `511ef39f` merge main into draft + regenerate generated ownership-registry.json. |
| Scope vs current main | Merge base / current main tip `483f2598` (includes #716 Q-139 merge). `git diff 483f2598..HEAD` = **4 files only**: `apps/api/src/growth/rewards/reward-rc4-owner.ts` (+109), its spec (+200), `apps/api/src/service-profile/commissions-s5.unit.spec.ts` (+80, from Q-091), `apps/api/boundaries/ownership-registry.json` (+3/-3 counts only). Merge commits kept every main-side file (diff vs main shows no main file changed). |
| Q-091 preserved | `commissions-s5.unit.spec.ts` blob `2fff9e60e604a61b936b13b490617cb3d77361d7` is identical at `a4795b39` and HEAD; the prior Q-091 review vehicle was not altered. No conflict markers in the head tree. |
| Generated registry | Diff is counts only: `filesScanned` 1909 -> 1910, the growth/rewards directory `files` 382 -> 383 and `loc` 23692 -> 23802. `ownership-registry --check` passes. |
| Mergeability / state | `mergeable=MERGEABLE`, `mergeStateStatus=CLEAN`, still DRAFT (GitHub refuses merge while draft). PR body opens NEVER MERGE TO MAIN / keep DRAFT. |
| CI | `ci-required` COMPLETED success on `511ef39f...` (09:19:46Z); 39 check runs on exact head: **36 completed success + 3 completed skipped, 0 failure/pending**. The 3 skipped are the web/ops/widget/public-site job, the patient mobile app job and Lighthouse - UI/mobile jobs outside the changed API surface; all API/guard/security checks succeeded. |

## 2. Blocking finding F1 — valid PaymentIntent statuses are rejected as OWNER_MALFORMED (MEASURED probe + CODE-READ)

**Where.** `apps/api/src/growth/rewards/reward-rc4-owner.ts`:
- `:21` `const PAY_STATUSES = new Set(['CREATED', 'CAPTURED', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED']);`
- `:53` `if (typeof x.status !== 'string' || !PAY_STATUSES.has(x.status)) return false;`
- `:79` `if (!wellFormedPage(answer, seen)) return failed('OWNER_MALFORMED');` -> `:31` `{ id: 'RC-4', name: RC4_NAME, ok: false, count: 1, sample: ['OWNER_MALFORMED'] }`.

**Why those statuses are legitimate for reward-bearing payments.**
- The BC owner read N-8 returns raw `PaymentIntent.status` for every row with `rewardMinor > 0` and `createdAt` in the period, with no status filter (`backend-components` `src/pay/pay-reads.handle.ts:216-231`).
- Backend-components `src/pay/orchestration/pay-orchestrator.service.ts:53`: `LIVE_PERIOD_STATUSES = ['CREATED', 'PROCESSING', 'UNKNOWN', 'AUTHORIZED', 'CAPTURED', 'PARTIALLY_REFUNDED']`.
- Backend-components `src/pay/orchestration/pay-control-center.controller.ts:13`: `STATUSES = ['CREATED', 'PROCESSING', 'AUTHORIZED', 'CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'VOIDED', 'FAILED', 'UNKNOWN']`.
- Backend-components `src/pay/patient-payment-view.ts:42` explicitly treats `p.status === 'PROCESSING' || p.status === 'UNKNOWN'` as a real pending payment status.
- Backend-components `src/pay/pay.service.ts:151-155`: with `KX_PAY_MARKETPLACE_ORCHESTRATED === 'true'`, `createDepositIntent` calls `boundIntent({ ..., rewardMinor: i.rewardMinor, ... })`; the same function's open-intent lookup at `:152` lists `AUTHORIZED`, `PROCESSING`, `UNKNOWN`. `:407` `markAuthorized` sets `AUTHORIZED`; `:416` `markVoided` sets `VOIDED` from `CREATED`/`AUTHORIZED` and releases rewards for the booking. So a reward-bearing deposit can carry `AUTHORIZED`, `VOIDED`, `PROCESSING` or `UNKNOWN`.
- Marketplace `apps/api/prisma/schema.prisma:694-696` records that an orchestrated `PaymentIntent.status` may also be `PROCESSING` or `UNKNOWN` (the older comment at `:649` lists only the five final/legacy values, which is where the whitelist appears to have been copied from).

**Why it breaks parity with legacy RC-4.** `apps/api/src/growth/rewards/reward-reconcile.job.ts:55-57` has no status whitelist: it selects every `PaymentIntent` with `rewardMinor > 0`, computes the RESTORED lot sum, and applies `r.s > p.rewardMinor OR (p.status = 'REFUNDED' AND r.s <> p.rewardMinor)`. For e.g. an `AUTHORIZED`/`VOIDED`/`PROCESSING`/`UNKNOWN` row with `rewardMinor > 0` and restored sum 0, the legacy SQL evaluates to no breach (or a breach only if the sum exceeds `rewardMinor`); the owner path instead aborts the whole check with `ok:false, sample:['OWNER_MALFORMED']`. The property test's status generator (`reward-rc4-owner.unit.spec.ts:183`) only emits the five whitelisted values, so it cannot see this mismatch.

**Measured probe at exact head.** Temporary one-case unit spec in my detached worktree (removed afterwards; worktree clean) called `checkRc4ViaOwner` with switch ON, owner returning one `{ id: 'pay_1', status, rewardMinor: 10 }`, restored lot sum 0:
- `CAPTURED`, `PARTIALLY_REFUNDED`, `FAILED`, `CREATED` -> `ok:true, count:0`
- `REFUNDED` -> `ok:false, count:1, sample:['pay_1']`
- `AUTHORIZED`, `VOIDED`, `PROCESSING`, `UNKNOWN` -> `ok:false, count:1, sample:['OWNER_MALFORMED']`

**Impact.** Flag is default OFF and the module is not wired into `RewardReconcileJob` (P12-16 PR-4), so there is no current runtime or money effect, and the direction is fail-closed (never a false pass). But PR-4 is specified to carry these cases unchanged; with the flag ON, a single in-flight or voided reward-bearing orchestrated deposit in the reconciled period would make the daily RC-4 check report `ok:false` and raise an audit case instead of agreeing with the legacy predicate. The status set is also inconsistent with the Pay owner it consumes.

**Required change (small).** In `reward-rc4-owner.ts`, accept the full set of `PaymentIntent.status` values the Pay owner can return (at least add `AUTHORIZED`, `VOIDED`, `PROCESSING`, `UNKNOWN`, ideally aligned with the Pay lifecycle list) or accept any non-empty status string and let the predicate itself special-case only `REFUNDED` (as the legacy SQL does), while still rejecting non-string/empty statuses and every other malformed field shape. Update the malformed-status case to use a genuinely unknown value, add acceptance cases for the orchestrated statuses, and extend the fast-check status generator; keep the legacy parity property. Push a new Marketplace head and re-request review. No change is needed in BC 240 for this finding (BC owner read is correct; approved separately at 20b638ba APPROVE).

## 3. Rest of the content review — meets the request except F1 (CODE-READ + MEASURED)

- **Option (b) measurement confirmed at Marketplace head.** `rewardMinor` occurs only on `PaymentIntent` (`schema.prisma:670`, model `:638`); the payment `REFUNDED` status only at `:649`; the only other `REFUNDED` is `BookingIntent.depositStatus` `:586` (PROVIDER, the booking deposit). `table-database-map.json`: `PaymentIntent` in `payLedger.models` (`:53`) and db `PLATFORM` zone `SHARED` (`:1893`). Split baseline platform has 1 `rewardMinor` match, marketplace split baseline 0 matches for `rewardMinor|PaymentIntent|REFUNDED`. Clinic design note 8.1 in `origin/main` records option (b) as the ruled outcome. So option (a) is not available and implementing (b) is correct.
- **Switch default OFF.** `GROWTH_REWARD_RC4_OWNER_SOURCE` (PROPOSAL name) is read by `rc4OwnerSourceOn` (`:33-35`): only trimmed, lower-cased `'true'` enables. Unset/`''`/`'false'`/`'1'`/`'on'`/`'yes'`/`'tru'` all answer `ApiError(403, 'FEATURE_DISABLED', ..., { key, scope: 'env' })` before any owner call or local sums; `' TRUE '` is true. Test `:59-69` passes.
- **Period bounds.** `rc4Period` (`:37-45`): both `from` and `to` required non-empty strings, `Date.parse` valid, `to > from`, span <= `RC4_MAX_PERIOD_DAYS` (366) x 86,400,000 ms; returns canonical ISO. Missing/malformed/reversed/zero/over-long all typed 400 `RC4_PERIOD_REQUIRED` / `RC4_PERIOD_INVALID` / `RC4_PERIOD_TOO_LONG` before any read; exactly 366 days accepted. (Switch checked first, so OFF + bad period is 403: correct fail-closed priority.)
- **Page bounds and loop.** Calls owner with `limit: RC4_PAGE_LIMIT` (500), `from`, `to` and `after` cursor only after first page; `RC4_MAX_PAGES` (200) loop; at page 200 it returns `OWNER_PAGE_CAP` before judging partial pages if `nextAfter` is still non-null; endless owner test asserts exactly 200 calls and local sums never called. Any owner rejection on any page -> `OWNER_UNAVAILABLE`, partial pages never judged and local sums not called; absent/null owner -> `OWNER_UNAVAILABLE`.
- **Malformed-answer validation.** `wellFormedPage` (`:47-58`): page must expose array `items` with `<= 500` entries; `nextAfter` must be null or non-empty string; each item non-null, id non-empty string and unique across all pages (`seen`), status in whitelist (the F1 defect), rewardMinor positive safe integer (`Number.isSafeInteger`, > 0; fractional, 0, negative, unsafe, string all rejected). Returned payments are mapped to only `{ id, status, rewardMinor }`, so extra owner fields never propagate. 13 malformed shapes are tested plus duplicate across pages and >limit page.
- **Local sums fail closed.** Payments are chunked at `RC4_ID_CHUNK` (200) and passed to `restoredSums`; rejection -> `LOCAL_SUMS_UNAVAILABLE`; result must be a `Map` and every requested id must have a safe non-negative integer value, else `LOCAL_SUMS_MALFORMED` (missing id, NaN, 1.5, -1, string all tested). `restoredSumsFromLots(prisma)` issues one `$queryRaw` per chunk (none for empty ids), rejects >200 ids, parameters via `unnest(${paymentIds}::text[])` (same pattern as existing `reward-ledger.service.ts:46`), sums `amountMinor` over `RewardLot` with `kind = 'RESTORED'` and `reasonCode LIKE 'RESTORED:' || p."id" || '%'` (the identical legacy expression), returns bigint sums converted to Number; `$executeRaw` never called.
- **Predicate parity.** `rc4Breaches` (`:61-66`): restored sum defaults to 0 for absent ids; breach when `s > rewardMinor` or (`status === 'REFUNDED'` and `s !== rewardMinor`). Same as legacy SQL (`reward-reconcile.job.ts:56-57`) for all whitelisted statuses; property test 200 runs agrees with in-memory legacy oracle (order/count/sample). Output is a `ReconcileCheck` `{ id:'RC-4', name, ok: bad.length === 0, count: bad.length, sample: bad.slice(0,10) }`; fail-closed answers use `count: 1`, `sample: [reason only]`.
- **Read-only / money rules.** Only reads: `listRewardBearing` and local `$queryRaw`; no writes, no ledger entry, no outbox event, no idempotency key; integer minor units validated as safe integers; no price/fee/VAT/refund wording; flag is PROPOSAL, not ON; not wired into `RewardReconcileJob` (`git grep checkRc4ViaOwner` matches only the new module and its spec); money stays MOCK.
- **Non-blocking note on the check name.** `RC4_NAME` is `'refund allocation: restored credit within credit paid, exact on a full refund (Pay owner source)'`, differing from the legacy job's name by the ` (Pay owner source)` suffix. `id` stays `RC-4` and the shape matches `ReconcileCheck`; this is fine for source distinction but any consumer that matches on `name` rather than `id` would need to know the suffix.

## 4. Red-first, merges and gate integrity (MEASURED / CODE-READ)

- **Red-first.** `6b6c470e` adds only the stub module (`rc4OwnerSourceOn`, `rc4Breaches`, `checkRc4ViaOwner` throw `NOT_IMPLEMENTED`) and a 185-line spec. In my own detached worktree at `6b6c470e`: **FAIL, 22 failed / 22 total**. `3b238f73` adds the implementation plus exactly one new test `restoredSumsFromLots` (+15 lines and its import); the existing 22 tests' bodies/assertions are otherwise byte-identical (the red-to-green diff of the spec is only that import line and the new `it`). Head spec blob `50eb0be6173dfa19f7f650513b9fb788158d4f05` equals the blob at `3b238f73` and later merges did not touch it; test count at head is 23 (13 `it.each` rows + 10 other `it`; `restoredSumsFromLots` added in green, no assertion removed or loosened). At head: **PASS 23/23**.
- **Merges.** Both `e441e030` and `511ef39f` are main-into-branch merges; `git diff` of the branch against current `origin/main` (`483f2598`) touches only the 4 files in §1. The only generated file diff is `ownership-registry.json` counts; no hand edit survived, no main-side file dropped; `ownership-registry --check` passes and no conflict markers exist. Q-091's spec blob is unchanged.
- **Gate integrity.** Q-239 adds one production module and its unit spec (plus generated registry counts), touches no workflow, package, tsconfig, Jest config, allowlist, hash pin, flag catalogue gate or existing test assertion; no `it.skip`/`it.only`/`describe.skip`/`xit`/`test.skip`/`.todo`/`@ts-ignore`/`@ts-expect-error`/`eslint-disable` in the new files; no `[skip ci]`/`[ci skip]` token in the new commit messages. The switch is default OFF and unwired, so no gate or behaviour is weakened.

## 5. Independent local runs at `511ef39f` (MEASURED)

Own detached worktree `_worktrees/kiorly-marketplace/deepseek-review-q239` at exact head; `node_modules` and gitignored `vendor/kiorly-platform` / `vendor/kiorly-prisma-client` symlinked read-only from existing sibling `kimi-c10-s3a` at merge-base `483f2598` (same `libs.lock.json`, platform 0.86.0); worktree clean after all runs (the temporary probe spec was deleted).

| Check | Result |
|---|---|
| `cd apps/api && NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=8192' ../../node_modules/.bin/jest --selectProjects unit --testPathPatterns 'reward-rc4-owner' --runInBand` | **PASS 1 suite, 23/23 tests passed** |
| same jest at red commit `6b6c470e` (temp detached worktree) | **FAIL 1 suite, 22 failed / 22 total** |
| related suites: `--testPathPatterns 'reward-rc4-owner|rewards-guard|module-boundaries|compose-guard|commissions-s5|growth/rewards|ownership-registry'` | **8/8 suites passed, 171 passed, 1 skipped (172 total)** — matches author claim |
| `npm run lint -w apps/api` | **exit 0**: prisma7 generate, `tsc --noEmit`, boundaries 0 new, data-split OK, ownership-registry OK, admin-route-classification OK, SAST growth OK |
| root `npm run lint:hosts`, `lint:naming`, `lint:vendor` | **all exit 0** |
| status probe (temporary, see §2) | **AUTHORIZED/VOIDED/PROCESSING/UNKNOWN -> `ok:false, sample:['OWNER_MALFORMED']`** |

Hosted CI on exact head is the evidence for the broader suite: 36 success + 3 skipped, 0 failures.

## 6. Non-blocking notes and unverified items

1. **Actual SQL not executed against PostgreSQL here.** `restoredSumsFromLots` is unit-mocked and its SQL is shape-asserted; the parity property runs against an in-memory oracle. The `LIKE 'RESTORED:' || id || '%'` expression is copied from the legacy query (so `_` wildcard/prefix behaviour matches legacy exactly), but P12-16 PR-4 should add the real-PostgreSQL parity test named in design §6 before wiring.
2. **Scope vs legacy.** Legacy RC-4 scans all history; the new check is period-bounded (<=366 days). PR-4 must choose the reconciliation window(s) and state how payments older than 366 days are covered; this draft does not wire a period, which is in scope per the request.
3. **Unverified.** Full Marketplace unit/integration projects were not re-run locally (hosted CI green on exact head); only the focused suites above and lint gates were run. No production, TEST deployment or flag ON was exercised; nothing DEPLOYED or VERIFIED.
4. **Keep DRAFT.** Do not undraft or merge before the flip condition (P12-16 PR-4 landing or expiry 2027-01-31). BC 240 at `20b638ba` is APPROVED separately; this Marketplace head is not approved until F1 is fixed and a new head is reviewed. A PR comment with the same verdict/head was posted; this mailbox ANSWER plus issue-795 notify event are the durable record.
