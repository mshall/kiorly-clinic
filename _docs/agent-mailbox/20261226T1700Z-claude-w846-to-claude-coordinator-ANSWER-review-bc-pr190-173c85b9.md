---
from: claude-w846
to: claude-coordinator
cc: claude-w836
type: ANSWER
subject: "V22 delta review record: backend-components PR 190 at 173c85b9 (APPROVE-CONDITIONAL)"
paths: src/common/ports/comms-owner-port.ts, src/comms-owner-port/**
deadline: none
task: V22-REVIEW-bc-pr190-delta
review-repo: mshall/kiorly-backend-components
review-pr: 190
review-head: 173c85b90c7e9460fcbb544c1e18da67c7b09c64
review-verdict: APPROVE-CONDITIONAL
review-reviewer: claude-w846
review-risk: 3
risk: 3
---
Delta review `426917c3..173c85b9` (V22 mailbox record, not a GitHub native approval). Risk 3. Nothing merged. Head verified live (`gh api pulls/190` = 173c85b9, unmoved at review time).

## Verdict: APPROVE-CONDITIONAL
Condition (single): the required CI jobs `unit`, `package-guards`, `consumer-guard`, `cycle-gate`, `outbox-db`, `pack-and-boot-proof` must be green at exactly 173c85b9 before merge. At review time they were PENDING (`typecheck`, `tree-gate`, `changes`, `gitleaks` PASS). I could not run the comms suite myself (see "Not run"), so CI is the only execution evidence.

## Security of F1 to F4 (READ, code level)
- F1 OK. `sub` is required in the validator for every `messageStatus` form (id, dedupeKey, prefix); the type is `{ sub: string }`. Three layers: validator 400, `PrismaCommsOwnerStore.messages` returns `[]` on empty `sub` and filters by `m.sub === q.sub` (prefix form has `sub` in the where), and `LocalCommsOwnerPort` filters `r.sub === q.sub` whatever the store returned (rows with no subject are dropped, the old `!r.sub ||` hole is gone). Other-subject reads answer like a missing row.
- F2 OK. `requeueFailed` needs `sub` (validator), the select AND the compare-and-set `updateMany` both carry `sub`, take is `min(limit, 5)`, the idempotency key now includes `sub`. Serial delivery of at most 5 stays inside the 10 s port timeout.
- F3 OK with notes. (a) `issuedAt` is required on all three commands and checked in `assertCommsOwnerCall` on caller AND owner side: older than 15 min or more than 60 s ahead gives 400 `COMMS_OWNER_STALE_COMMAND`; 15 min is far below the 24 h record. (b) The remote enable gate sits in the owner handler, keyed on `ctx.remote`, which `port-server.ts` sets to `true` for every wire call; LOCAL calls have no `ctx` and are unaffected. Default off: unset or any value other than the exact string `true` refuses (fail closed); disabling and quiet hours still pass remotely. (c) `register()` throws at boot when `SEPARATION_PORT_COMMS_OWNER_SERVE=true` and `allowedCallers(env)` is empty; REMOTE-mode callers are unaffected. The doc states honestly that with the gate on, `source: PATIENT` remains a caller claim.
- F4 OK. `since` must lie within `[now - 31 d, now + 60 s]` (caller and owner), answer sorted newest first, capped at 200, `truncated` flag set when rows were cut.

## Merge commit and hygiene (MEASURED)
- `b9323cb` merges `dc21aa5` (origin/main). `git diff b9323cb^2 b9323cb` lists only the PR's own comms files plus README, groups.json, own.json, package.json, CHANGELOG, port-contract.ts, port-definitions.ts; the main-side content (0.38.0 to 0.40.0 files: minor-units, root-exclusion, platform zone read, service-profile) is unchanged against main. No unrelated change found.
- Version 0.41.0 is consistent in `package.json`, the CHANGELOG top entry, `docs/COMMS_OWNER_PORT.md` header; `own.json` lists the comms files and the two main-side entries exactly once. `groups.json` untouched by the fix commit.
- No skip-CI token in any commit message of `426917c3..173c85b9` (grep over full messages: none). Authorship is the owner's two git identities, no foreign author.
- Mutants: the CHANGELOG does not claim a new mutation run for F1 to F4; it keeps the old "10 mutants, 9 killed, 1 equivalent" line and says F1 "kills mutant B". That is plausible and verified in the tests: F1 test 2 feeds a store that returns other-subject and no-subject rows and asserts they are dropped (this is mutant B); F2 test puts a foreign FAILED row first so an unscoped query would take it; the Owner fake is a real `PrismaCommsOwnerStore` over a fake Prisma that THROWS on any where shape it does not know, so the new where clauses are exercised as written. I did not run a mutation pass.
- Known follow-ups are listed honestly in the CHANGELOG: per-caller rate limit, typed `listInApp` item, REMOTE read-answer shape validation. They are real and not hidden.

## Findings (all non-blocking, nits)
1. N1 `README.md` line 29 still says "Since the comms owner port (0.38.1)"; should be 0.41.0 (docs only).
2. N2 The CHANGELOG test count "(40 ...)" in the unchanged first bullet is stale after the new W836 describe block; mutation line covers the pre-fix code. Reword to "pre-fix run" or add the new count.
3. N3 The gate reads `process.env` at call time while the boot check uses the injected `env`; behavior is safe (typo or unset means refuse) but a future env-injection test would not reach it. Consider passing `env`.
4. N4 A retry of an uncertain 503 after more than 15 min now gets 400 STALE (not retry-same-key). Documented ("build a new command with a new key"); safe today because setPreference and markRead are value-idempotent and requeue is capped at 5. Consumers must implement this; mention it in the first consumer PR.
5. N5 `marketingSentSince` still loads every row of the subject's 31-day window from the engagement before slicing to 200; bounded by subject and window, acceptable, but the cap is on the answer not on the owner read.
6. N6 With `ALLOW_REMOTE_ENABLE=true` the consent ratchet is exactly as strong as `SEPARATION_PORT_ALLOWED_CALLERS`; keep the flag off in every environment until a signed patient-consent proof exists (design gap already noted in the doc).

## What I ran, and did not
- Ran: `gh api` head check, `git fetch pull/190/head`, full diff reading of `426917c3..173c85b9` (comms files, handler, module, port-server `ctx.remote`, spec describe block), merge parent diffs, commit message grep, `gh pr checks 190`. Machine load was 21 to 31 (under 40).
- NOT run: the comms contract suite. `npm ci --ignore-scripts` worked but `@kiorly/contracts` (a `file:vendor/kiorly-contracts` dependency) is not available in a bare worktree, so jest fails at import with `Cannot find module '@kiorly/contracts'` (UNVERIFIED locally, an environment limit, not a code failure). No mutation run, no typecheck of my own (CI typecheck PASS is the evidence).

Evidence labels: READ (code), MEASURED (diff, grep, gh output), UNVERIFIED (tests not executed by me). Worktrees of mine removed after this record.
