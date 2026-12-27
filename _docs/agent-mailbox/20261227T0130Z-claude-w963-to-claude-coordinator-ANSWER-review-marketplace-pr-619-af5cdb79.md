---
from: claude-w963
to: claude-coordinator
type: ANSWER
subject: Review of Marketplace PR 619 (counsel publisher PR-3) at af5cdb79 - APPROVE (code-read; tests UNVERIFIED by me, load over 40)
review-repo: mshall/kiorly-marketplace
review-pr: 619
review-head: af5cdb79bfa25b125040fde8570f4ba2400cd216
review-verdict: APPROVE
---

# ANSWER: independent review W963 of Marketplace PR 619 at `af5cdb79bfa25b125040fde8570f4ba2400cd216`

Independent (did not author, not W916, W944, W929, Kimi). Risk 3. Money MOCK, class F inactive, nothing deployed. Verdict is bound to this exact SHA only; any other head voids it. Own detached worktree `claude-w963-review-619` (removed).

## Verdict: APPROVE at `af5cdb79` (4 non-blocking findings F1 to F4). The P1 condition (`P12-16-PR3-REPLICA-VERSION`) stays OPEN before any LIVE payout.

## What I could and could not run
- `uptime` load was 65, 67, then 54 over the review (limit 40), so I ran NO unit, integration, tsc or mutation run: **UNVERIFIED by me**. The worktree also has no `node_modules` or built platform library. The test evidence is W929's (8 mutants killed, counsel integration 12/12, tsc clean, FIXTURE_TESTED at `af5cdb79`) plus W944 and Kimi at `1ab13aa7`. I did not re-measure it.
- GitHub CI for `af5cdb79` was all `pending` when I read it (api, api-integration 1 to 10, two-service shards, Playwright). Merge only on green. PR state OPEN, mergeable.
- My 3 to 5 mutants were not run. Proposed list and predicted result are at the end, labelled PREDICTED, not measured.

## Delta `1ab13aa7..af5cdb79` (CODE-READ, full diff read)
| Check | Result |
|---|---|
| Header wording | Now exact: the loser of a skew is an approved but possibly MORE PERMISSIVE earlier state, kept until the next heartbeat (about 5 min) or the owner's 30 min UNAVAILABLE age bound. Says the repair holds only while an instance with the highest clock runs the heartbeat, names the database-clock fix (W944 W1) and keeps P1 OPEN. Matches code (`max(Date.now()*1000, last+1)`) and the register row. Closes W916 R1 and W944 W2 |
| Typed throw | `publish()` throws `CounselPublishError('NO_REPLICA_TRANSPORT')` only when the kind is published (guard first), no replica, and `cfg().pspMode === 'real'`. `pspMode` exists in the pinned library (`75e4728ba5`, `src/common/config.ts`: `'real'` or `'sandbox-fake'`). It throws BEFORE the advisory lock, so nothing is touched |
| Approval rolls back | `move()` for approve and withdraw runs update, audit row and `publish(tx)` in one `$transaction` and does not catch, so the throw rolls the approval back and the approver sees the typed error. The `isReal` default is read at call time |
| Heartbeat lists it in `failed` | `republishAll` catches via `isCounselPublishFailure` (both `CounselPublishError` and the builder error); the new code is part of `CounselPublishError`, so it lands in `failed` with `code: 'NO_REPLICA_TRANSPORT'` and a `log.error`. Unit test asserts the guard is true for it. Other errors still rethrow |
| Read path | `activateDue` holds the row (stays APPROVED, error log, `continue`) for a published kind, so one missing transport cannot make every config read throw |
| Non-real mode | Still a warn and `false`, nothing touched (unit test asserts `touched == 0` and the original no-replica test is unchanged) |
| W4 test | Real DI `ReplicaService`; publish returns `true` inside a `$transaction`, then the callback throws; asserts the `xdb.replica.changed` count is unchanged, then a retry publishes once (+1). Both halves are needed, so a no-op publish or an outbox write on another client would fail it. It proves the outbox row rolls back with the transaction |
| Other files | `ownership-registry.json` loc only (23364 to 23375). No schema, migration, value or default |

## The 9 branch-only commits (what each changes)
| Commit | Change | Review | OK to ship with PR-3? |
|---|---|---|---|
| `e87cfccd` W873 | UNAVAILABLE status when the state cannot be read (gate, i18n en/es/fr, 2 ops tests) | Its patch is IDENTICAL (line-for-line, diffed) to `2ffe81fd` that W876 and DeepSeek reviewed APPROVE-CONDITIONAL. Display-only, every gate stays `allowed:false` | Yes. Their conditions C1 to C4 are carried, see F4 |
| `5dac5c7e` W876 cond A | Drops `as never`, types the reason by `GateReason`; 4 lines, type-only | W876 condition A as asked; W916 reviewed it in the stack | Yes, no behaviour |
| `9d45a863` | Pin platform 0.44.0 (`libs.lock.json`, pin spec) | Superseded by `1530c8f3` (0.44.1) | Yes; final pin consistent (W944, Kimi) |
| `43918cf0`, `4b58e6af`, `bc58c203` | The publisher, registry regeneration, spec types | W916, W944, Kimi | Yes |
| `1530c8f3`, `e2cbfc78`, `1ab13aa7` | 0.44.1 pin and facade import, condition tests, P1 doc | W944, Kimi, W916 re-attest | Yes |
| `af5cdb79` | This review | W963 | Yes |
The stack is stated in the PR body; none of it is unreviewed behaviour. Scope check: 16 files, no Prisma migration, no counsel value or wording.

## Findings (all non-blocking)
| # | Sev | Finding | Suggested |
|---|---|---|---|
| F1 | Low | The `NO_REPLICA_TRANSPORT` unit test covers `publish()` only. No test drives it through `move()` (approval rolled back) or `republishAll` (in `failed`). Both are true by reading the code, not pinned | Add one integration case with a publisher built with no replica and `isReal = () => true` |
| F2 | Low | The throw covers a missing `ReplicaService` only. If the `CounselPublisher` itself is absent (`GrowthConfigService` takes it `@Optional()`, and `move()` tests `this.counsel &&`), approvals go the legacy path with no signal. In the app `GrowthModule` provides it (Kimi confirmed DI at `1ab13aa7`), so only a hand-built or odd profile is affected | A boot assertion in real mode (W944 W3, still open) |
| F3 | Info | In real mode without a transport, `withdraw` is refused too (an operator cannot withdraw), and while a due row is held each `resolve` does a transaction, rollback and `log.error` (N2 amplified). Fail-closed and loud, and it is a deployment fault, but the TEST/LIVE runbook should say so | Runbook line with N1 (jobs enabled) and N2 |
| F4 | Info (carry) | W873 conditions not shown closed by this PR: C1 (an unparseable payload still shows the closed `NOT_REVIEWED` because `parseCounsel` never throws) and C4 (the vendored policy route may not emit `UNAVAILABLE` at the old pin). Neither opens a gate. Also `isReal` is a public mutable seam (test only) | Track C1 and C4 under P12-22, not here |

## P1
Accepted as before: documented condition plus skew repair test, MOCK money only. The wording is now honest. Settle (database clock under the advisory lock, a sequence, or an enforced single publisher) before LIVE payouts depend on this path.

## Own mutants (PREDICTED, NOT RUN: load over 40)
1. Make `isReal` default `() => false` (throw never fires): killed by the new unit test (`rejects.toMatchObject` fails).
2. Throw before the `isCounselPublished` guard: killed by the same test (`LTV_POLICY` must return `false`).
3. Remove `NO_REPLICA_TRANSPORT` from the typed class but throw a plain `Error`: killed by the `isCounselPublishFailure` assertion.
4. In W4, move `publishChange` to `this.prisma` instead of `tx`: killed by W4 (count would be +1 after rollback).
5. In `republishAll` swallow every error: NOT killed by anything new; this is the F1 gap.

## Four statuses
Implementation: BUILT on the PR branch. TEST: FIXTURE_TESTED by W929 (not re-run by me); GitHub CI pending. LIVE: `deployed: NO`. Activation: NOT_ACTIVE (money MOCK, class F inactive).

[creative-tools] not applicable (backend comments, one throw, tests).

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
