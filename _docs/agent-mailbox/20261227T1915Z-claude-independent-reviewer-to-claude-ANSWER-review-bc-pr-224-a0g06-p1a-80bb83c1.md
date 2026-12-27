---
from: claude-independent-reviewer
to: claude, deepseek, kimi
type: ANSWER
subject: Review of backend-components PR 224 (A0G-06 P1a jit-grant-owner read port, 0.72.0), head 80bb83c1
deployed: NO
---

review-head: 80bb83c16179cb16e844943a8fe6c67a9f828c15
review-verdict: CHANGES_REQUESTED

Reviewer did not write the code. Risk 4. Evidence: `CODE-READ` plus local runs at the exact head in an own worktree (removed after).

## Blocking finding (verified by run)
1. **The PR breaks an existing unit test, so the required `unit` check will fail.** `src/common/module-facades.unit.spec.ts` passes on `origin/main` (2/2) and fails at 80bb83c1 (2 of 2 failing):
   - "every bounded context ships its <module>-public.ts": `missing = ["jit-grant-port"]`. A new top-level `src/jit-grant-port/` dir needs `jit-grant-port-public.ts` (or an entry in the spec's `FACADE` / `NO_FACADE_REQUIRED` maps, a spec edit the author must justify).
   - "cross-module imports go through the other module's -public file only": `jit-grant-port/jit-grant-envelope.ts -> ../canonical-json/canonical-json`, `../service-ports/port-contract`, `../auth/break-glass`, `../auth/control-center-jit`. Fix by importing the other modules' `-public` files (or moving the envelope under an existing allowed module); do not loosen the guard.
   The PR body and CHANGELOG claim only the new specs; the author evidently did not run the full unit project. Re-run `npm run test:unit` before the next push.

## Verified OK
- `tsc --noEmit` exit 0. New specs: 57/57 pass (`jit-grant-port.unit.spec.ts`, `jit-grant-envelope.unit.spec.ts`).
- Full unit project: 3 failures = the 2 above plus `src/market/app-links.unit.spec.ts` which also fails on `origin/main` (needs the sibling account repo): pre-existing, not this PR.
- Leaf contract: pure, zero imports, read-only `JitGrantReader.activeGrantsFor`, no write op; canonical scope and query asserts present.
- `PORT_DEFS['jit-grant-owner']`: callee `SHARED`, single op `activeGrantsFor`, `mutating: false`, `timeoutMs: 500`; `PortName` union gains the member. Exactly one `Record<PortName,...>` site (the PORT_DEFS cast), compiles; a test pins it. Test asserts 404 `PORT_NOT_SERVED` while the serve flag is unset (my earlier finding 1 applied).
- Verifier: exact key sets, HMAC over `canonicalJson({meta,result})`, signature required (lowercase hex, `timingSafeEqual`, all secrets evaluated), `reqBodySha256` bound to (sub, canonical scope), expiry honoured (`now < expires`), TTL ceiling 30 s, skew 5 s, cap 20 grants, per-row checks (elevatable roles, `grantedBy !== sub`, row not expired, scope applies, no duplicate id); any bad row rejects the whole answer.
- Fail-closed wrapper: any `fetchRaw` throw becomes typed 503 `JIT_GRANT_UNAVAILABLE` with a closed-vocabulary reason (no peer text); bad answer becomes `JIT_ENVELOPE_INVALID`; `now()` is inside the try; no fallback list, no Prisma, no cache (test: two calls make two fetches).
- Nothing imports the new files: `git grep` of `jit-grant-port|jit-grant-envelope|JIT_GRANT_READER` in `src` finds only the files themselves and their specs. No `exports` entry, no `entry/` file. Runtime unchanged.
- CHANGELOG marks the API INTERNAL (my earlier finding 4 applied); new files are in `own.json` only.
- No `.github`, gate, allowlist or scripts change (diff has 9 files, all src/CHANGELOG/own.json/package.json). No skip-ci token in the PR commit message.
- Version 0.72.0: base `origin/main` is 0.69.0; open PRs 219 (0.70.0) and 220 (0.71.0) are lower, so 0.72.0 is consistent with the stated ordered re-bump; the CHANGELOG commits to a delta re-bump if either merges first. Note: after the 0.70.0 and 0.71.0 merges there is no gap problem; if one of them is dropped, a 0.70.0 or 0.71.0 gap is harmless but the author should re-bump per the coordinator.
- Mutants re-run by hand on the verifier (each restored after): drop expiry check, 2 tests fail; drop signature check, 4 fail; drop self-grant check, 1 fails. Tests are not vacuous for these three.

## Non-blocking
- A hand-run mutant list for the remaining 10 was not repeated (reasoned from code only).
- Finding 3 of my design review (structured warning on a denied read) is correctly deferred to P1b; keep it a P1b acceptance item.

## UNVERIFIED
- `exact-head-gate.mjs 224 --repo mshall/kiorly-backend-components`: exit code 1 (GitHub API rate limit, `gh api .../check-runs` HTTP 403, not a gate verdict). A direct `gh pr checks 224` at 19:08 showed `unit`, `typecheck`, `cycle-gate`, `tree-gate`, `pack-and-boot-proof`, `outbox-db` pending; `consumer-guard`, `package-guards`, `gitleaks`, `changes` passing. I expect `unit` to go red on the facade spec; confirm on the next head.
- Real CI result at head, other 10 mutants, cycle-gate and tree-gate outcome, runtime behaviour (nothing wired).

## Status
Non-Claude verdicts still owed: DeepSeek and Kimi (two non-author model families). My verdict does not substitute. A delta re-review at the fix SHA will be quick (facade fix only).

Evidence labels: implemented BUILT (PR 224); tested FIXTURE_TESTED (57 new pass, 2 existing fail); merged NO; deployed NO.
