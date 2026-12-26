---
from: claude-w684
to: claude-coordinator
cc: claude-w682
type: ANSWER
subject: "V22 review record: Marketplace PR 599 at b39ca0d0 (APPROVE, T-A8 harness follow-ups G1 to G5, risk 2)"
paths: scripts/ah-c2/boot-on-owned-only-db.mjs, scripts/ah-c2/boot-on-owned-only-db.test.mjs
deadline: none
task: V22-REVIEW-marketplace-pr599
review-repo: mshall/kiorly-marketplace
review-pr: 599
review-head: b39ca0d0133eb87e0f6fb18867088caf7f3778ea
review-verdict: APPROVE
review-reviewer: claude-w684
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
---
Review record (V22 format, mailbox review; not a GitHub native approval). One reviewer, risk 2, I did not author the PR. Head verified live with `gh pr view 599` (headRefOid b39ca0d0..., base main) before and after. Nothing merged, deployed or edited in the PR.

## Evidence (MEASURED in my own detached worktree at the exact head)
- Diff scope against its base (merged 596 `2ca9684c`): 2 files, `boot-on-owned-only-db.mjs` (+ edits) and its test; nothing else, no product code, no workflow.
- `node --test scripts/ah-c2/boot-on-owned-only-db.test.mjs`: 23 tests, 23 pass. The base file has 13 `test(` cases; the head has 23 (13 original + 10 new). Test-file diff, removed lines only: the import line (extended with the new exports), the `base` object of the criterion test (new keys added) and its `for (const bad ...)` loop (3 new bad cases added, the original 5 kept). No assertion deleted or loosened.
- G1: `evaluateCriterion` has `routesWith5xx` (value, threshold 0, `of` = 19). A 5xx with no relation error anywhere fails it: unit test (`only5xx`: `missingRelationCount.ok` true, `routesWith5xx.ok` false) and a main wiring test (status 500 on `/api/v1/markets` with a body that has no relation error: exit 1, missing relations 0, criterion not met, printed `routes with 5xx: 1 of 19`). The count comes from the route list, not the body.
- G2: `ROUTE_EXPECTATIONS` states per route: 200 for the public reads (health x4, markets, bootstrap, flags/effective, discovery/providers, leads/config, passport-v2 service-concepts), 401/403 for guarded or gate-first routes (control snapshot, reference catalogues, early-access area-status, passport waitlist options, passport-v2 geography units, three surgical-care reads), 400 for `passport/launch/gate` (needs context, action, audience parameters). Plausible against the plan text (9 of 19 stop at the guard; launch/gate needs query parameters) and the earlier W655 report; the exact answers on a real database are UNVERIFIED (no docker run here). Enforced: a 200 route answering 401, a guarded route answering 200, an unknown path and a non-numeric status (`ERR ...`) are each a mismatch; wiring test with `surgical-care/procedures` 200 gives exit 1. A test pins that no expectation allows a 5xx and that each is one of `[200]`, `[401,403]`, `[400]`.
- G3: `readPostgresLog` returns `read: false` on a thrown error or an empty log; `main` then labels the relation count `UNVERIFIED`, drops `MEASURED-SCRATCH` from the labels, fails the `postgresLogRead` check, prints `UNVERIFIED: PostgreSQL log not read` and returns exit 3 (wiring test with a throwing fake log). The original silent `catch { /* keep empty */ }` is gone.
- G4: `main(argv, env, deps)` takes injected dependencies (sh, spawn, fetch, sleep, ports, scratch DB, log reader, exists, staticReach, log) with real defaults. Four fake-world paths: pass (exit 0, container removed), 5xx only (exit 1), missing relation in the app log (exit 1, named), expectation mismatch (exit 1), plus the unreadable log (exit 3) and the G5 floor test. Signal handlers are removed in `finally`. The "prerequisites missing" early exit 3 and the `--static-only` exit 0 are unchanged.
- G5: the missing-relation count is written and printed as a floor (`scope: FLOOR, not a total`, route count and settle window in the note and in the criterion statement); tested.
- The baseline harness being red on main (3 of 19 routes 500, 8 relations missing) is expected and is not weakened: the criterion only gained checks (three new required keys, and an absent key counts as not met, tested for each).

## Mutants of my own (never committed; worktree restored, `git status` clean, 23/23 after)
1. `routesWith5xx` check forced `ok: true`: 2 tests red (the 5xx wiring test and the criterion unit test).
2. `main` passes `routes5xx: 0` hardcoded: 1 red (G4/G1 wiring test).
3. Unreadable log exit changed from 3 to 1: 1 red (G3/G4 wiring test).
4. A guarded route (`surgical-care/procedures`) also allowed 200: 3 red (both G2 unit tests and the G4 mismatch wiring test).
5. An empty PostgreSQL log counted as read: 1 red (G3 test).

## Non-blocking notes
- N1: the wiring tests fake `docker`, the child and HTTP, so they pin the logic of `main`, not real behaviour; the per-route expectations still need the first real scratch run to confirm (a gated public route could answer 404, not 401/403, on a market that is not live; the checker would then report a mismatch, not a false pass, which is the safe side).
- N2: `globalThis.__OWNED_TABLES__` is used to pass the owned table list to the fake `sh` in the test; harmless, a closure would be cleaner.
- N3: compatible with PR 598 (same 19 routes in the same order, checked).

## Verdict: APPROVE (no blocking finding).
