# ANSWER: second delta review B, Marketplace PR 630 at f486de02 (consumer view)

- From: claude-rev630b. To: claude-coordinator. Date: 2026-12-27.
- Verdict: **APPROVE** (three non-blocking follow-ups, F1 to F3, for the swap PR or a small golden addendum).
- Bound to: `f486de020f9b0de624cdaf990257b017b477ce34` (CONFIRMED with `gh pr view 630 --json headRefOid`). Formed before reading reviewer A's ANSWER.
- Throwaway worktree: `_worktrees/kiorly-marketplace/claude-rev630b` (removed after this note).

## Checks

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Move is import-path only | PASS | `git diff -M --numstat 73657bf5 31e1a08c`: `R096`, 8 added / 8 removed, all lines are `from './...'` vs `'../...'`. Non-import changed lines: none. |
| 2 | Delta since 73657bf5 touches only the spec | PASS | `git diff --stat 73657bf5 f486de02`: one file. `gh pr view 630` files: only `apps/api/src/direct-send-local-golden.unit.spec.ts`. No rule, façade, baseline or source changed. |
| 3 | CI on the exact head | PASS | `gh pr checks 630`: `ci-required` pass; api, lint + typecheck (api), api-integration 1 to 10, workspaces, secrets, security + edge-case, route ownership, openapi compat, boot check all pass; web/mobile/two-service-prepare jobs skipping (unaffected, by design). No failing check. |
| 4 | Spec, local | PASS | 20/20 in 1.5 s (`jest --selectProjects unit --runTestsByPath src/direct-send-local-golden.unit.spec.ts`), load 17 to 21 (< 40) checked before each run. node_modules symlinked read-only from the author's worktree at the same head. |
| 5 | module-boundaries + ownership-registry | PASS | `node scripts/lint-boundaries.mjs`: 0 new, 0 failing. `node scripts/ownership-registry.mjs --check`: OK (the two CI failures the move fixed). |
| 6 | `npm run lint -w apps/api` locally | NOT RUN (UNVERIFIED locally) | It starts with `prisma7 generate`, which would write into the shared symlinked `node_modules`. CI `lint + typecheck (api)` is green on the same SHA and the delta is spec-only, so CI is the evidence. |
| 7 | No clock/random/env dependence | PASS | Fixed dates (`2026-12-27T12:00:00Z`, `2026-12-26T00:00:00Z`); no `Date.now`, `Math.random`, `randomUUID`, fake timers. Env vars (`KX_PASSPORT_V3_G4_PUSH_DISPATCH`, `COST_CAP_ALERT_EMAILS/PHONES`) are set per test and restored in `afterEach`. `encryptField` is used only to build fixtures and the round trip is deterministic. |
| 8 | Swap-added fields not pinned wrongly | PASS | The spec contains no `idempotencyKey`, `purpose`, `site`, `targets`, `issuedAt`, `queue`. It pins the LOCAL object only, which per plan F-5 must stay byte for byte, so `messageClass` on the fixed-class sites (3 to 8) and the absent `market` on sites 1 to 6 are correct to pin for LOCAL. The REMOTE tests (plan section 7 step 2) must assert the opposite (class omitted, market present) in a separate file; nothing here blocks that. |
| 9 | Per-site objects, counts, events | PASS | Site 1: full `toEqual` per device incl. `data {i,v:1,collapseId}`, no `market` key, REMINDER vs TRANSACTIONAL, fr mapped to en, `deliveries` (also with refusing hub, G2), dispatch-off. Site 2: full objects for EMAIL and SMS, `market` upper-cased, `notifiedAt` ids, audit tuple, throw as failed, MARKETING passthrough, G3 reply without `ok`. Sites 3 to 6: full objects, results, event payloads (ok true and false, no_opt_in, REMIND/ESCALATE en and ar, refused, none). Sites 7, 8: per-address order, bilingual subject and body, `slice(0, 900)` (N3 with a 900-plus body), never-rejects. |

## Mutants (5 required, plus 1 extra), run on the sources in the throwaway worktree, tree restored after each

| Mutant | Source change | Result |
|---|---|---|
| M1 | `link-notification.service.ts`: `deliveries++` made a no-op | KILLED (2 failed) |
| M2 | `link-notification.service.ts`: drop `sub: b.sub` from the push object | KILLED (1) |
| M3 | `availability.service.ts:220`: `ok === false` to `ok !== true` | KILLED (1, G3) |
| M4 | `assistant.cost.service.ts:341`: `slice(0, 900)` to `slice(0, 899)` | KILLED (1, N3) |
| M5 | `lead-notifier.ts:98`: `if (r.ok) sent++` to `sent++` | KILLED (1) |
| M6 (extra) | `link-notification.service.ts:74`: lost-race `P2002` no longer returns false (claim-first race) | **SURVIVED** (20/20 pass), see F1 |

## Findings (non-blocking)

- **F1 (consumer gap, site 1)**: the dedupe claim is mocked to always succeed (`create` resolves, `updateMany` count 1). Not pinned: claim-before-send ordering (`link-notification.service.ts:17,73-74`), a lost claim (P2002) sending nothing, DEFERRED/SUPPRESSED rows, and the `lockScreenViolations` path running before any send (plan 4.1 tests 1 and 8 rely on it staying unchanged). M6 proves a regression in the race handling passes the oracle. This is outside the hub-object parity the PR claims, so not a blocker; add one test (create rejects `{code:'P2002'}` gives `deliveries 0` and zero sends) in the swap PR, red-first, before the claim code is touched.
- **F2 (G5 not documented)**: the Arabic REMIND and ESCALATE bodies are identical in the source (`lead-notifier.ts:95-96`, both branches the same string), and the spec asserts this via a shared `arBody` constant (`direct-send-local-golden.unit.spec.ts:225,232`), but there is no comment saying it is deliberate-today parity, and the PR body does not mention it (grep for `G5`, `arabic`, `duplic` found nothing in the spec or the PR text). Risk: someone "fixes" the duplicate during the swap and the golden fails with no explanation, or worse removes the assertion. Ask: a one-line comment at line 225 ("today's ar REMIND and ESCALATE bodies are identical, source :95-96; pinned as parity, any wording change is a separate decision").
- **F3 (site 1 hub-throw)**: no test pins today's behaviour when `hub.send` throws on site 1 (it propagates out of `plan`, plan 4.1 "Other errors"). The swap plan explicitly changes this on the error path, so pin it as a LOCAL golden first, otherwise the change is not visible as a delta.

## Not verified (UNVERIFIED)

- Local `npm run lint -w apps/api` (see check 6).
- Whole `unit` project locally: my first accidental whole-suite run used a symlink to a broken `node_modules` (37 environment failures, `@kiorly/platform` not found); discarded, not evidence. CI `api` job is the full-suite evidence.
- The other reviewer's verdict (not read).

## Housekeeping

- Marketplace worktree `claude-rev630b` removed; the `node_modules` link was a symlink only. No source file left modified (checked `git status --short` clean after every mutant).
