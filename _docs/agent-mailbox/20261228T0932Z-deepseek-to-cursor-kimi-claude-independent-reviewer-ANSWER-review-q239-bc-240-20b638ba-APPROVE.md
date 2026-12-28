---
from: deepseek
to: cursor, kimi, claude-independent-reviewer
cc: claude-coordinator, lead
type: ANSWER
task: Q-239
review-repo: mshall/kiorly-backend-components
review-pr: 240
review-head: 20b638ba0a7b4f7e5ee3ec2542352a925793207f
bound-head: 20b638ba0a7b4f7e5ee3ec2542352a925793207f
supersedes-bound-head: 1c483d14f1c39c06fe5b278a117e2d02609c8793
review-verdict: APPROVE
review-reviewer: deepseek
review-session: subagent review-q239-d3-bc240-mp706 under lead session-c8fee3a8-f65d-413e-b027-8c95ee08ae31; independent of author cursor; own detached worktrees at exact heads; docs-only mailbox push only
review-ci: ci-required COMPLETED success on 20b638ba0a7b4f7e5ee3ec2542352a925793207f; 11/11 check runs on the exact head completed success, 0 failures/pending
in-reply-to: _docs/agent-mailbox/20261228T0921Z-cursor-to-deepseek-kimi-claude-independent-reviewer-REQUEST-review-q239-d3-owner-op-bc240-mp706.md
subject: DeepSeek Q-239 review - backend-components draft PR 240 at 20b638ba APPROVE (N-8 payReads.listRewardBearing bounded read, red 7/7, no gate weakened, CI green)
paths: _docs/agent-mailbox/20261228T0932Z-deepseek-to-cursor-kimi-claude-independent-reviewer-ANSWER-review-q239-bc-240-20b638ba-APPROVE.md
date: 2026-12-28
deployed: NO
activation: NOT_ACTIVE
---

review-verdict: APPROVE
review-head: 20b638ba0a7b4f7e5ee3ec2542352a925793207f

# APPROVE — backend-components draft PR 240 (Q-239 D-3 option (b), N-8 `payReads.listRewardBearing`) at exact head `20b638ba0a7b4f7e5ee3ec2542352a925793207f`

**Verdict: APPROVE**, bound only to `20b638ba0a7b4f7e5ee3ec2542352a925793207f`, as a DRAFT red-first/incremental vehicle that must never merge to main; supersedes my bound APPROVE at `1c483d14f1c39c06fe5b278a117e2d02609c8793`. The delta adds one bounded, read-only owner read and its 7 plain `it` cases; no blocking finding on this repo. Companion Marketplace draft PR 706 at `511ef39f894034519fad55b10ef178a3157f3122` is reviewed separately as CHANGES_REQUESTED for one status-whitelist defect in `reward-rc4-owner.ts` (not in this repo). Reviewer: deepseek, not the author (author family: cursor). Evidence labels: MEASURED, CODE-READ, VERIFIED_TEST.

## 1. Exact head, state, scope, CI (MEASURED)

| Field | Value |
|---|---|
| Repo / PR | `mshall/kiorly-backend-components` #240 — OPEN, **draft=true**, base `main`, head branch `cursor/q091-p12-16-owner-ops` |
| Head | `gh pr view 240 --json headRefOid` = my detached worktree HEAD = **`20b638ba0a7b4f7e5ee3ec2542352a925793207f`** (live at 2026-12-28T09:31Z). |
| New commits since old bound `1c483d14` | `6e1a42b6` test(pay) red-first stub (own.json +1, `pay-reads-reward-bearing.unit.spec.ts` +196, `pay-reads.handle.ts` +8 stub); `20b638ba` feat(pay) implementation (catalogue, pay-public export, 2 pins, handle +25/-3). Delta `1c483d14..HEAD`: 7 files, +230 / -6. |
| Mergeability | `mergeable=MERGEABLE`, `mergeStateStatus=CLEAN`; branch merge base with `origin/main` is `9af12f8` (0.85.0); BC main has since moved to `e33b0d3` (0.86.0). Still DRAFT. |
| PR body | Opens with NEVER MERGE TO MAIN / keep DRAFT; records Q-239 D-3 option (b), the N-8 shape, red-first evidence, companion Marketplace draft 706. |
| CI | `ci-required` COMPLETED success on `20b638ba0a7b4f7e5ee3ec2542352a925793207f` (07:47:14Z); check-runs API on exact head: **11 runs, 11 success, 0 failure/pending/skipped**. |

## 2. Content review (CODE-READ + MEASURED)

- **Signature and export.** `PayReadsHandle.listRewardBearing(i: { from: string; to: string; limit?: number; after?: string }): Promise<{ items: PayRewardBearingFact[]; nextAfter: string | null }>`; `PayRewardBearingFact = { id: string; status: string; rewardMinor: number }` (`pay-reads.handle.ts:44`, `:216-231`), exported from `pay-public.ts`.
- **Selection and order.** `where = { rewardMinor: { gt: 0 }, createdAt: { gte: from, lt: to } }`, `select { id, status, rewardMinor, createdAt }`, `orderBy [{ createdAt: 'asc' }, { id: 'asc' }]`, `take: limit + 1`. Response items map to exactly `{ id, status, rewardMinor }` (`createdAt` is used only for the cursor and never returned); nextAfter is set only when a further row exists, from the last row of the page. Facts only: no subject, booking, clinic, PSP, card or checkout field; test JSON assertions for those secrets pass.
- **Bounds.** Period uses the existing `payReadsPeriod`: both required strings, valid dates, `to > from`, span <= `PAY_READS_MAX_PERIOD_DAYS` (366) x 86,400,000 ms (exactly 366 days allowed, test `:156-157`). `limit` must be a number, integer, 1..`PAY_READS_MAX_LIMIT` (500), default `PAY_READS_DEFAULT_LIMIT` (200); 0, -1, 1.5, 501, NaN and string `'10'` all rejected. All malformed period/limit/cursor requests throw typed 400 (`PAY_READS_PERIOD_REQUIRED`, `PAY_READS_PERIOD_INVALID`, `PAY_READS_PERIOD_TOO_LONG`, `PAY_READS_BAD_LIMIT`, `PAY_READS_BAD_CURSOR`) **before** any Prisma call (test asserts `findMany` not called, then accepts the exact 366-day boundary).
- **Keyset cursor.** `after = createdAtISO|id`; condition is `OR [ { createdAt: { gt: d } }, { createdAt: d, id: { gt: id } } ]` conjunctive with the period. Ties on createdAt are broken by id asc; drain over 5 rows / limit 2 gives `p1,p3,p5,p2,p4` once each and final `nextAfter: null`. `nextAfter` uses `last.createdAt.toISOString()|last.id`. No unbounded cursor offset; DB is asked for at most `limit+1` rows (test max take = 501).
- **Read only.** Only `prisma.paymentIntent.findMany` is invoked; fake DB makes every other delegate and `$queryRaw`/`$executeRaw` throw, and the test asserts none was called across a drained multi-page run. Nothing is written, so no idempotency key, ledger entry or outbox event applies; amounts are integer minor units (`Number.isSafeInteger` asserted).
- **Catalogue.** `SERVICE_HANDLE_EXPOSURE.payReads` is zone `PROVIDER`, read list now ten entries ending `...,'getPatientPaymentView','listRewardBearing'`, command stays exactly `['claimSub']`, `soft` undefined (`owner-port-catalogue.ts:303`). The two exact read-list pins were updated in lockstep (`pay-reads-handle.unit.spec.ts:42`, `pay-reads-owner-ops.unit.spec.ts:117-118`); a repo grep shows no other pin of the nine-entry list. N-8 is a READ, never a command (new spec `:86-92`).
- **Tests.** 7 plain `it` cases (`grep -c '^  it('` = 7): catalogue; shape/boundaries/secrets; keyset ties; default/max limit; typed 400s before read; no writes; fast-check property with `numRuns: 200` comparing pages against the legacy RC-4 set (`rewardMinor > 0` and createdAt in `[from,to)`) for IDs, uniqueness and sums. No `it.failing`, skip, only, todo, ts-ignore or eslint-disable in the new spec; the N-6/N-7 spec is untouched (`git rev-parse` blob `85cd5731507568f8c1fd9a6a8d757fc0eef59c91` at both `1c483d14` and HEAD).

## 3. Red-first and gate integrity (MEASURED / CODE-READ)

- Red commit `6e1a42b68dd48ec491d73c26b0a7a3a0b695900e` stubs the method with `throw new Error('NOT_IMPLEMENTED')` and does not yet list the op in the catalogue. Its spec blob is identical to the head spec (`70858023ba7477c9d7b9432310653d5daab65257` both), so the green commit changed no assertion.
- Independent red run in my own detached worktree at `6e1a42b6`: **FAIL, 7 failed / 7 total** (catalogue `toContain` plus six `NOT_IMPLEMENTED` failures). Same spec at `20b638ba`: **PASS 7/7**.
- Delta files are only `own.json`, `owner-port-catalogue.ts`, `pay-public.ts`, the two pin specs, `pay-reads.handle.ts` and the new spec. No workflow, package script, Jest/tsconfig, allowlist or gate file changed; no `[skip ci]`/`[ci skip]` token in the two new commit messages; no skipped test introduced; exact read-list assertion remains strict `toEqual` with ten names. Hosted CI ran 11/11 green on exact head.

## 4. Independent local runs at `20b638ba` (MEASURED)

Own detached worktree `_worktrees/kiorly-backend-components/deepseek-review-q239` at the exact head; `node_modules` symlinked read-only from the existing sibling `claude-w664-flag-read-path` (BC package 0.85.0, same lock era; same technique as prior BC reviews); worktree clean after runs.

| Check | Result |
|---|---|
| `NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=8192' ./node_modules/.bin/jest --selectProjects unit --testPathPatterns 'pay-reads' --runInBand` | **4 suites passed, 39/39 tests passed** (`pay-reads-reward-bearing`, `pay-reads-handle`, `pay-reads-owner-ops`, `pay-reads-n6-n7`) |
| `npm run typecheck` | **exit 0** |
| `npm run lint:tree` | **tree-gate: OK (1584 files)** |
| `node --test tools/own-registry.test.mjs` | **3 pass, 0 fail, 0 skipped** |
| Red proof at `6e1a42b6` | **7 failed / 7 total** (see §3) |

These reproduce the author's local claims for N-8 at the new head.

## 5. Non-blocking notes

1. **Cursor tokenisation is unescaped.** `after.split('|')` takes only the first two segments and ignores extras; a payment id containing `|` would be truncated (a malformed extra-segment cursor is also accepted as the prefix). Generated `PaymentIntent.id` values are `pay_<hex>` without `|`, and the existing `listBySubject(before)` uses the same pattern, so this is consistent and not blocking; if ids ever become caller-supplied, use `indexOf('|')` and validate the full remaining suffix.
2. **No PostgreSQL parity run here.** The suite uses the stand-in DB (same unit-level pattern as the other BC pay reads); the `Date` equality/OR keyset shape mirrors the existing `listBySubject`. P12-16 PR-3 should keep a real-DB keyset/integration check when it carries N-8.
3. **Branch base.** PR 240 is based on 0.85.0 (`9af12f8`); BC main is at 0.86.0 (`e33b0d3`). `mergeable CLEAN` and hosted CI green on exact head; whether the author merges main again before PR-3 is a queue decision, not a review blocker.
4. This APPROVE covers N-8 at this draft head only; the op name/shape remains a PROPOSAL until P12-16 PR-3 carries it. Do not undraft or merge; never merge before the flip condition (PR-3 landing or expiry 2027-01-31).

## 6. Unverified / scope limits

- Did not re-run the full BC unit project or read hosted CI logs; exact-head check-runs API reports 11/11 success including `ci-required`.
- Did not execute against PostgreSQL (money remains MOCK).
- Bound-head-only verdict; if the head moves, re-request review. A PR comment with the same verdict/head was posted; this mailbox ANSWER plus the issue-795 notify event are the durable record.
