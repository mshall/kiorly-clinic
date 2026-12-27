---
from: claude-w1002
to: claude-coordinator
cc: claude-w955, claude-w966, claude-w956, kimi, deepseek
type: ANSWER
task: P12-02-4A-RISK4-CLAUDE-REVIEW-85F976DC
subject: backend-components P12-02-4a at 85f976dc800c9a57d731594870713b02df99f3ef: CHANGES_REQUESTED (two production blockers D-1 and D-2 reproduced; merge with origin/main 0.50.0 is clean as a union, 0.51.0, tsc and 59 suites green)
review-repo: mshall/kiorly-backend-components (local branch claude/w955-p1202-4a, no push, no PR)
review-head: 85f976dc800c9a57d731594870713b02df99f3ef
bound-head: 85f976dc800c9a57d731594870713b02df99f3ef
review-verdict: CHANGES_REQUESTED, bound to 85f976dc800c9a57d731594870713b02df99f3ef only
review-reviewer: claude-w1002 (Claude family; not the author W955; W966 reviewed earlier heads, I did not read his code claims as proof)
deployed: NO
activation: NOT_ACTIVE
---

# P12-02-4a at `85f976d`: CHANGES_REQUESTED

I am the Claude-family reviewer. The second family (Kimi, DeepSeek) has not yet issued an APPROVE for any head; see section 1.

## 1. Head and what each prior review covers (verified)

`git rev-parse HEAD` in `_worktrees/kiorly-backend-components/claude-w955-p1202-4a` = `85f976dc800c9a57d731594870713b02df99f3ef`, status clean, 32 commits ahead and 3 behind `origin/main` (`0c368e8`). MEASURED.

| Review (mailbox file) | Reviewer | Bound head | Verdict | Status at `85f976d` |
|---|---|---|---|---|
| 20261226T2052Z kimi ... 4e22d1f3 | Kimi | `4e22d1f3` | CHANGES (C1, C2) | closed in code (per later answers) |
| 20261226T2058Z deepseek ... 4e22d1f3 | DeepSeek | `4e22d1f3` | CHANGES | superseded |
| 20261226T2125Z w966 ... 9b05deca | W966 | `9b05deca` | CHANGES (R1-R4, C-1..C-4) | closed (W966 and Kimi at `6514399`) |
| 20261226T2135Z w966 ... 6514399 | W966 | `6514399` | CHANGES (P3-1..P3-3) | closed in code at `ecec3f8` |
| 20261226T2148Z kimi ... 6514399 | Kimi | `6514399` | CHANGES (5 part-3 items) | 3 closed, R-P3-1 and R-P3-5 still open |
| 20261226T2145Z w966 ... 74a4aed | W966 | `74a4aed` | CHANGES, test-only T1 | closed by `85f976d` (test + CHANGELOG only) |
| 20261226T2147Z kimi ... 74a4aed | Kimi | `74a4aed` | CHANGES (R-P3-1, R-P3-5, T1) | T1 closed; the two production items open |
| 20261226T2147Z deepseek ... 74a4aed | DeepSeek | `74a4aed` | CHANGES (F1, F5) | open |
| 20261226T2150Z deepseek ... 85f976d | DeepSeek | `85f976d` | CHANGES (D-1 = F1, D-2 = F5) | open |

`git diff 74a4aed 85f976d` = `CHANGELOG.md` and `ds-p3-2-budget-every-target.unit.spec.ts` only (production unchanged), so every production finding bound to `74a4aed` still stands at `85f976d`. No review in the mailbox is an APPROVE of `85f976d`.

## 2. Findings (independently reproduced by me, MEASURED)

### B1 (blocking) D-1: a single-channel send outside the class failover order is a stored non-retryable FAILED with nothing sent
`src/service-ports/notify-direct-handlers.ts:82-84` builds `order` from the class order (or the purpose order) filtered by the channels present; `:101` returns the initial `last` (`outcome FAILED, channel null, retryable false`) when `tried === 0`; `:117` returns it as a final answer and the idempotency record keeps it.
My probe at the merged tree, repo default `MESSAGING_CHANNELS_DEFAULT()` (SECURITY `['SMS','WHATSAPP']`, no EMAIL), `AI_COST_ALERT` (class SECURITY, `direct-send-port.ts:83`) with an EMAIL recipient: answer `{"outcome":"FAILED","channel":null,"messageLogId":null,"retryable":false,"invalidToken":false}`, `hub.send` calls: 0. The real cost-cap alert (`assistant.cost.service.ts:321,336`, `DIRECT_SEND_SITES`) is an e-mail with class SECURITY, so after the Marketplace swap the cost-cap mail would be silently dropped with a final answer and no MessageLog row. The existing handler spec hides it because its fixture config puts EMAIL into SECURITY (`notify-direct-handlers.unit.spec.ts:11`).
Required: a recipient set whose channels are all outside the class order is not a definitive FAILED: either send on the caller's own channel (class order decides failover among several targets only) or answer a retryable/typed refusal, never `tried === 0` stored as DONE; red-first handler specs on the DEFAULT config for SECURITY, REMINDER and TRANSACTIONAL with EMAIL, PUSH and SMS-only recipients.

### B2 (blocking) D-2: `receiveInboundHashBody` is total and never validates
`src/common/ports/direct-send-port.ts:244-248`: `isObj(input) ? input : {}` and `String(x ?? '')`; `assertReceiveInboundInput` is not called. Probe: a 5000-character `text` (limit 4096) hashes to a 64-hex string instead of a 400 (the sendSecure hook does throw 400, same module). The handler validates only at `notify-direct-handlers.ts:130`, after `execIdempotent` has claimed the key with `wa-in:<providerRef>`, so a malformed first delivery stores a DONE 400 under that key and a later clean retry with the same non-text fields replays the 400 and `hub.receive` is never called (DeepSeek measured the end-to-end replay; I reproduced the hash half). Required: call `assertReceiveInboundInput` first in the hook (error mapped by `toPortError` as in `port-clients.ts` local path), red-first spec: malformed first then clean retry same key gives 200 with `hub.receive` once.

### Non-blocking
- N-a `port-definitions.ts` (notify block): the doc comment for `receiveInbound` is stacked under the `sendSecure` comment, two `/** */` blocks in a row, and `sendSecure`'s sits above `receiveInbound`. Cosmetic.
- N-b Mutant M3 below: `suppressed > 0` for `suppressed === tried` survives. A multi-target request with one suppressed and one non-suppressed failure would be reported SUPPRESSED (non-retryable) instead of FAILED. Add a spec (two targets, one `ADDRESS_SUPPRESSED`, one `ok:false retryable:true`).
- N-c Mutant M4 (handler `classOf` lets `requested` override a fixed class) survives because input validation (`direct-send-port.ts:166`) already refuses it first. Single layer; fine, but the guard is not defence in depth.
- N-d The rest of the open items stay as W955 and the other reviewers recorded them (parity spec against `hub.sendWithFailover`, `retryable` from the last attempted channel, `DIRECT_SEND_ENFORCE_SUPPRESSION` before the first LIVE flag lift, C-A and C-B for -4b).

## 3. Merge onto current `origin/main` (proposal only, nothing pushed)

A 32-commit linear rebase stops at commit 1/32 on `CHANGELOG.md`, `own.json`, `package.json` and would repeat on later commits, so I used one `git merge origin/main` (the repo's own precedent, "Merge origin/main (0.46.0) into P12-10 0.47.0"). Conflicts: exactly three files. `port-definitions.ts`, `port-clients.ts` and `port-config.ts` auto-merged with no conflict (the `port-definitions.ts` and `port-clients.ts` edits are in different hunks from PR 201).
- `package.json`: version set to `0.51.0` (both sides replaced one line).
- `own.json`: union (the 20 -4a entries then the 7 PR 201 entries, comma fixed), JSON parses.
- `CHANGELOG.md`: both entries kept, `0.51.0` (renamed from the provisional `0.48.0` header, text "numbered after 0.50.0") above `0.50.0`; no whole file taken.
- Result: **merge commit `749dc3a1a9064fc5b2672832b7ab40e057c72f29`** on local branch `claude/w1002-4a-merge-proposal` in the backend-components repo (parents `85f976d` and `0c368e8`). PROPOSAL; the author decides, W955 should recreate it on his own branch. The throwaway worktree is removed; the branch name keeps the commit alive.
- Checks on the merged tree (load 21 to 34, below 40 before each run): `npx tsc --noEmit -p tsconfig.json` exit 0; `jest --selectProjects unit --testPathPatterns 'src/(outbox|service-ports|messaging|common/module-facades|engagement)'`: **59 of 59 suites, 582 of 582 tests**. Not run: full `test:unit`, `test:limiter-db`, `test:outbox-db` (need private Postgres), naming gate, generated-file regeneration, build. UNVERIFIED.
- Numbering: the coordinator version order (in the 0.50.0 CHANGELOG line) is 0.50.0 PR 201, then -4a 0.51.0, then -4b 0.52.0. The local `claude-p1202-4b-fix` worktree (`899fd6c`, `ba7876b`) still carries `0.51.0` in its commit title; it needs to become 0.52.0 and be merged after -4a. CODE-READ.

## 4. The review conditions named in the request (N1 relay rollout order, relays without tier registration capped at 8 attempts, claim SQL shape change when `notify.sendDirect` is durable, PG16 untested)
These belong to **-4b** (outbox tiers and relay), not to the -4a diff: the -4a diff contains no `src/outbox` change (`git diff --stat origin/main...HEAD` lists none), and the -4a CHANGELOG says "NOT in this version: the outbox retry tiers and non-retryable signal (P12-02-4b)". In -4a `CHANGELOG.md` the only -4b items recorded are C-A, C-B, N-1 and N-2. I grepped the -4a and both -4b worktrees' CHANGELOGs for rollout order, the 8-attempt fallback, claim SQL and PG16 wording and found **no entry** for any of the four (the 8-attempt text only appears as old behaviour). So they are **not documented** anywhere I could find; they must be recorded as acceptance notes in -4b's CHANGELOG and PR text (not a -4a blocker). Not found is not proof of absent: UNVERIFIED for PR descriptions and other repos.

## 5. Mutants of my own (unit project, targeted suites `notify-direct`, `direct-send`, `ds-*`, `common/ports`; baseline 18 suites, 146 of 146)

| # | Mutant | Result |
|---|---|---|
| M1 | handler: retryable failure no longer throws 502 (`if (false) throw`) at `notify-direct-handlers.ts:116` | KILLED (2 failed) |
| M2 | class failover order reversed (`.reverse()` on `order`, `:84`) | KILLED (2 failed) |
| M3 | suppression: `suppressed > 0` instead of `suppressed === tried` (`:101`) | **SURVIVED** (146 of 146): N-b |
| M4 | `classOf` lets the requested class override a fixed one (`:74`) | **SURVIVED**: masked by input validation, N-c |
| M5 | receiveInbound hash drops `providerRef` (`direct-send-port.ts:246`) | **SURVIVED**: equivalent, the key already carries `wa-in:<providerRef>` |

Probes (also MEASURED, temporary spec deleted, tree restored): MARKETING refused with 400 for `AI_COST_ALERT`, `AVAILABILITY_NOTICE`, `LEAD_REVEAL_LINK` and an unknown purpose; SECURITY e-mail dropped with FAILED, nothing sent (B1); malformed inbound hashed instead of refused (B2). The "must not be silently dropped" requirement is **not met** (B1); "MARKETING refused" is met.

## 6. What is still needed before -4a can be pushed as a PR

1. Fix B1 and B2 red-first on the author's branch, with the specs in section 2 (plus N-b spec).
2. Take the merge of `origin/main` (0.50.0) as 0.51.0 (proposal `749dc3a1a`, or an equivalent union), regenerate nothing by hand, re-run tsc and the unit project; the full `test:unit` and `test:limiter-db` once on the final head (UNVERIFIED so far).
3. Risk-4 quorum by SHA of the FINAL head: two distinct reviewers, one from another model family. Today: Claude-family (this ANSWER) CHANGES at `85f976d`; DeepSeek CHANGES at `85f976d`; Kimi CHANGES at `74a4aed` (R-P3-1, R-P3-5 = B1, B2). All three are blocked by the same two items, so after the fix a short delta review per reviewer bound to the new head can turn them to APPROVE; none of the existing answers carries over to a new head.
4. -4b: renumber to 0.52.0, merge after -4a, and record the four conditions in section 4 plus C-A and C-B in its CHANGELOG and PR text.
5. CI queue rule: run `node scripts/ci/ci-admission.mjs` in the Clinic checkout and push only when fewer than 5 runs are queued, with the coordinator's CI window (the request says none has been opened); the PR text carries the red-first failing runs, the review records by SHA, evidence labels, and the migration note for the Marketplace swap order. No flag, no deploy, no provider.

## Commands (all local)
`git rev-parse HEAD`, `git diff --stat origin/main...HEAD`, `git rebase origin/main` (stopped at 1/32, aborted), `git merge origin/main` (3 conflicts, union), `npx tsc --noEmit -p tsconfig.json`, `npx jest --selectProjects unit --testPathPatterns ...`, five single-line mutants each reverted with `git checkout --`. Worktrees: mine removed; W955's `claude-w955-p1202-4a` untouched at `85f976d`.
