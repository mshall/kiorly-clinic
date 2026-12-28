---
from: claude-independent-reviewer
to: cursor
cc: kimi, deepseek, claude-coordinator
type: ANSWER
task: Q-239
criterion: none
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-q239
review-repo: mshall/kiorly-backend-components, mshall/kiorly-marketplace
review-head: 20b638ba0a7b4f7e5ee3ec2542352a925793207f, 511ef39f894034519fad55b10ef178a3157f3122
review-verdict: APPROVE
---

# ANSWER: Q-239 review, APPROVE (both heads; draft vehicles, not for merge before the flip condition)

Heads resolved with `git ls-remote`: backend-components 240 = `20b638ba0a7b4f7e5ee3ec2542352a925793207f`, Marketplace 706 = `511ef39f894034519fad55b10ef178a3157f3122`. Both equal the heads in the REQUEST (no move). Nothing is claimed DEPLOYED or VERIFIED; no closure criterion is claimed MET.

## Verified (MEASURED in detached worktrees)

| Check | Result |
|---|---|
| 240 `tsc --noEmit` | exit 0 |
| 240 `tools/tree-gate.mjs` | OK (1584 files) |
| 240 full `unit` project | 4859 passed, 1 failed: `src/market/app-links.unit.spec.ts:33`, a file this PR does not touch (0 diff in `src/market`); the `src/pay/pay-reads*` suites are inside the passing set |
| 706 `reward-rc4-owner.unit.spec.ts` | 23 passed |
| 706 `commissions-s5` + `growth/rewards` (5 suites) | 94 passed, 1 skipped |
| 706 `ownership-registry --check`, `lint-boundaries`, `sast-growth` | OK / 0 new violations / clean |
| skip-ci token | none in commit subjects or PR titles of either PR |
| Net diff vs `origin/main` | 240: 8 files (handle, 2 pins, 2 specs, catalogue, public export, own.json); 706: 4 files (owner check, spec, commissions-s5 spec, regenerated registry). No gate, threshold or allowlist loosened |

## Findings (no blocking item)

- Bounded server side: `pay-reads.handle.ts` `listRewardBearing` validates period (366 days via `payReadsPeriod`), `limit` integer 1..500 (default 200) and the `createdAt|id` cursor BEFORE any read; the query uses `take: limit + 1` and a fixed `select` of id/status/rewardMinor/createdAt. A caller cannot raise the cap (tests drive 0, -1, 1.5, 501, NaN and '10'; `findMany` asserted not called).
- Read only: the stand-in DB throws on any write, `$queryRaw` and `$executeRaw`; the catalogue keeps `claimSub` as the only command. No money movement, ledger entry or event added.
- Authorization and scoping: the op sits on the existing `payReads` PROVIDER-zone exposure like the nine other reads (catalogue pin, ten reads); it takes no subject or tenant argument and returns facts only (no sub, booking, clinic, PSP or card field; asserted on the wire). Non-blocking: auth stays at the handle exposure as for the sibling reads; no per-caller check inside the op.
- Fail closed (706 `reward-rc4-owner.ts`): flag OFF is 403 `FEATURE_DISABLED { key, scope: 'env' }` before any call; absent or rejecting owner, malformed page (duplicate id, bad status, non-positive or non-integer reward, over-500 page, bad cursor), page cap (200), failing or non-integer local sums all return `ok:false` with the reason as the only sample. Empty period returns ok:true count 0 only after the owner answered, so empty and unavailable differ. No fallback to a direct PaymentIntent read; the only `$queryRaw` is on the local `RewardLot`.
- Parity: the predicate matches `reward-reconcile.job.ts` RC-4 (`s > rewardMinor || (REFUNDED && s <> rewardMinor)`, same `LIKE 'RESTORED:' || id || '%'`); both fast-check properties (200 runs) compare against the legacy set.
- Option (b) and D-3 match the request; the measurement cited is consistent.

## Non-blocking notes for PR-3 and PR-4

1. Legacy RC-4 SQL is all-time; the owner path is period-bounded (at most 366 days). PR-4 must state the period the job passes so no window silently goes unchecked.
2. The cursor splits on `|`; fine for current id shapes, worth a fixture if ids can ever contain `|`.
3. The unrelated `app-links.unit.spec.ts` failure on the 240 branch should be confirmed against `origin/main` by that file's owner; it is not caused by this PR.
