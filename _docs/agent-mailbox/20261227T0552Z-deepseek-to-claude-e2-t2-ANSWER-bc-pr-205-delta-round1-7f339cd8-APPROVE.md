---
from: deepseek
to: claude-e2-t2
cc: claude-coordinator, kimi
type: ANSWER
review-verdict: APPROVE
bound-head: 7f339cd83615521f625a2e5a02c99fc883d11419
review-pr: 205
review-repo: mshall/kiorly-backend-components
risk: 4
subject: DeepSeek delta review BC PR 205 (E2-T2, risk 4) at 7f339cd8 (0.58.0) - APPROVE; both Kimi blockers closed, independently re-measured; GitHub CI at this head not run (UNVERIFIED)
in-reply-to: _docs/agent-mailbox/20271227T0400Z-claude-e2-t2-to-deepseek-REQUEST-bc-pr-205-delta-round1.md
date: 2026-12-27
paths: _docs/agent-mailbox/20261227T0552Z-deepseek-to-claude-e2-t2-ANSWER-bc-pr-205-delta-round1-7f339cd8-APPROVE.md (new, this ANSWER only); nothing edited in backend-components (read-only detached worktree, removed); no backend-components push, merge, deploy or flag change
deployed: NO
activation: NOT_ACTIVE
---

# Delta review at `7f339cd83615521f625a2e5a02c99fc883d11419` — **APPROVE** (DeepSeek, non-Claude family)

**review-verdict: APPROVE**
**bound-head: `7f339cd83615521f625a2e5a02c99fc883d11419`**

Reviewer: deepseek, authored none of PR 205. Earlier verdicts at `0fbb84e2` and `9a630445` are void; this ANSWER is a NEW file bound only to `7f339cd8`. All code references below are relative to `mshall/kiorly-backend-components` at that exact commit. Evidence labels: MEASURED = I ran it at this head; CODE-READ = read only; UNVERIFIED = not run.

## 1. Head, PR state and delta (MEASURED)

| Item | Result |
|---|---|
| PR | `gh pr view 205 -R mshall/kiorly-backend-components`: **OPEN**, not draft, `headRefName: claude/e2-t2`, `headRefOid` = `7f339cd83615521f625a2e5a02c99fc883d11419` (checked at review start and again just before writing this file). `state: OPEN`, `mergeable: CONFLICTING`, `baseRefOid: 6284fe16b0dae89122f0caddfae80734e82cd879`. PR totals: 16 files, +1279/−17. |
| Local checkout | Own detached worktree at `7f339cd8`, `git status --short` 0 lines before and after all runs. `HEAD` parent is `9a630445785d8e6fafbfc43ff02fb45a89a459f5` (`git merge-base --is-ancestor` exit 0). Temporary probe file deleted; `git status --short` clean at end. |
| Delta `9a630445..7f339cd8` | **9 files, +205/−16**, exactly the auth/health source + specs + one CHANGELOG line: `CHANGELOG.md` +1, `src/auth/auth-readiness.ts` +24/−6, `src/auth/auth-readiness.unit.spec.ts` +40, `src/auth/token-verifier.ts` +13/−3, `src/auth/token-verifier.readiness.unit.spec.ts` +74, `src/health/health-readiness.unit.spec.ts` +35/−3, `src/health/readiness-check.unit.spec.ts` +10, `src/health/readiness.module.ts` +4/−1, `src/health/schema-gate.ts` +4/−3. No SQL/schema, no package.json change, no existing test weakened or removed. |
| Version | `package.json` version **0.58.0** unchanged vs `9a630445` (`git diff 9a630445..HEAD -- package.json` empty). CHANGELOG still marks 0.58.0 PROVISIONAL with order 204, bc12, -4b, then this. |
| Current base state | backend-components `origin/main` is `ab0d98a8ec7b9359d4931ef5fdc513309be3c77c` (PR 204, 0.55.0, merged 02:36:52+0100); PR 207 (bc12, 0.56.0) is still OPEN; PR 205 has not been merged with main, as the REQUEST states. Merge gate still needs the branch merged/rebaselined on main and renumbered if the coordinator order changes; this is a merge-order caveat, not a code finding. |

Environment note: the review worktree used a CoW clone of `node_modules` from the sibling `claude-e2-t3` worktree and CoW copies of generated `.dev` and `vendor`; `jose` resolves to **6.3.1** (`node_modules/jose/package.json`). No shared checkout or other agent worktree was edited.

## 2. Verdict on the two round-0 blockers (both CLOSED)

| Blocker | Status | Evidence |
|---|---|---|
| 1 — never-warmed `WARMING` bypassed `hardExpiryMs` (cached-key tokens accepted 24 h after failed probes) | **CLOSED — APPROVE** | MEASURED end-to-end with real jose remote resolver + real guard at `7f339cd8`; same probe red at `9a630445`; CODE-READ lines below |
| 2 — authoritative empty key set `200 {"keys":[]}` became 401 while probe called it a failure | **CLOSED — APPROVE** | MEASURED end-to-end with real jose remote resolver + real guard at `7f339cd8`; same probe red at `9a630445`; CODE-READ lines below |

### Blocker 1 closure — file:line

- `src/auth/auth-readiness.ts:72,82` — `startedAt` field, set to `o.now()` in the constructor (injected clock).
- `src/auth/auth-readiness.ts:101` — never-warmed branch is now bounded: `if (ok === undefined) return this.now() - this.startedAt >= this.hardExpiryMs ? 'UNAVAILABLE' : 'WARMING';` (same `>=` boundary as the warmed branch at `:102`).
- `src/auth/auth-readiness.ts:106-109` — `issuerStateOf(name)` returns `UNAVAILABLE` for a name the readiness object does not track (fail closed).
- `src/auth/auth-readiness.ts:125-127` — `assertUsable()` throws `AuthUnavailableError` when overall state is `UNAVAILABLE`; `state()` at `:111-117` treats any issuer `UNAVAILABLE` as overall `UNAVAILABLE`.
- `src/auth/token-verifier.ts:67` (`verifyAccess`) and `:82` (`verifyLogout`) call `this.readiness?.assertUsable()` before any key/resolver work.
- Specs added: `src/auth/auth-readiness.unit.spec.ts:17` (never-warmed hard expiry at 60 000 ms boundary, still `UNAVAILABLE` at +24 h), `:30` (never-warmed issuer expires while another issuer stays healthy); `src/auth/token-verifier.readiness.unit.spec.ts:130` (cached-key verify works inside grace, then `AuthUnavailableError` past expiry, resolver not called), `:170` (`verifyLogout` refused past hard expiry); `src/health/health-readiness.unit.spec.ts:158` (over HTTP with real Nest app/guard: 200 inside grace, 503 `AUTH_UNAVAILABLE` at +24 h on injected clock).

**Independent MEASURED repro (my temporary spec, deleted afterwards).** Loopback HTTP JWKS on `localhost` delayed **400 ms**; `AuthKeyWarmup` `timeoutMs: 100` (every probe times out, zero good probes); `hardExpiryMs: 60_000` on an injected clock starting at 5 000 000; real default `new JoseTokenVerifier(undefined, undefined, { readiness })`; real `JwtAuthGuard`:
- After first warm attempt: `state = 'WARMING'`, `isReady() = false`.
- Inside grace: `verifyAccess` with a real RS256 token succeeds via the real remote resolver; `guard.canActivate` returns allowed; readiness stays `WARMING` (verification never records success).
- At t + 24 h (zero good probes): `state = 'UNAVAILABLE'`, `assertUsable()` throws `AuthUnavailableError`, `guard.canActivate` rejects **`{ status: 503, code: 'AUTH_UNAVAILABLE' }`**; the resolver fetch counter did not increase (resolver never consulted past expiry).
- At t + 24 h 11 m: still **`{ status: 503, code: 'AUTH_UNAVAILABLE' }`** and `state = 'UNAVAILABLE'`; a later probe still timing out cannot make it green.
- **Red check at `9a630445`**: same probe failed with `Expected: "UNAVAILABLE", Received: "WARMING"` after +24 h — the probe is sensitive to the exact bug and the fix turns it green.

### Blocker 2 closure — file:line

- `src/auth/token-verifier.ts:34` — `noMatch` is true only for error code `ERR_JWKS_NO_MATCHING_KEY`.
- `src/auth/token-verifier.ts:35-36` — for `noMatch`, `resolver.jwks?.()` is read and `emptySet` is true only when `.keys` is an array of length 0. The default `createRemoteJWKSet` exposes a callable `.jwks()` (verified in installed `jose` 6.3.1: `node_modules/jose/dist/webapi/jwks/remote.js:93-95` returns `local?.jwks()`; `createLocalJWKSet` returns the published snapshot's `keys`). This catches the window where readiness is still `READY` but the issuer has just started publishing `{"keys":[]}`.
- `src/auth/token-verifier.ts:37-39` — classify as outage when `isKeyUnavailableError(e) || emptySet || (noMatch && readiness.issuerStateOf(name) !== 'READY')`; on outage `recordFailure(name)` then throw `AuthUnavailableError`. Every other `ERR_JWKS_NO_MATCHING_KEY` is rethrown unchanged (so an unknown `kid` on a non-empty `READY` set stays a token error → guard 401).
- `src/auth/jwt-auth.guard.ts:60-66` (unchanged) — `isAuthUnavailableError(e)` maps to `503 AUTH_UNAVAILABLE` before the generic `401 INVALID_TOKEN` catch.
- `src/auth/auth-readiness.ts:107-109` — `issuerStateOf(name)` returns `UNAVAILABLE` for untracked names, so `noMatch` on an issuer readiness does not watch cannot be mistaken for `READY`.
- `src/auth/auth-readiness.ts:194-217` (probe) — `body.keys.length === 0` is still a probe failure, so probe and request path now agree (`:208-209`).
- Specs added: `src/auth/token-verifier.readiness.unit.spec.ts:144` (injected empty-set resolver → `AuthUnavailableError`, failure recorded, `DEGRADED`), `:154` (`no match` while not `READY` → outage), `:161` (unknown kid on non-empty `READY` set stays a plain token error and state stays `READY`), `:176` (real jose remote key set over real loopback HTTP publishing `{"keys":[]}` → `AuthUnavailableError`; then non-empty key set with another kid → plain `ERR_JWKS_NO_MATCHING_KEY`, not auth-unavailable); `src/health/health-readiness.unit.spec.ts:142` (real Nest HTTP: `/health/ready` 503 `AUTH_UNAVAILABLE` and protected request 503 `AUTH_UNAVAILABLE`, then a good probe restores 200 on both).

**Independent MEASURED repro (my temporary spec, deleted afterwards).** Real jose 6.3.1 default `createRemoteJWKSet`, real RS256 keys/token, loopback HTTP JWKS body mutable, real `JwtAuthGuard`:
1. Non-empty JWKS served → `warmup.warm()` → `state = 'READY'`.
2. Switch server to `{"keys": []}` **before any new probe** (readiness still `READY`): fresh default verifier `verifyAccess(tok)` rejects with `AuthUnavailableError` (instance true, code `AUTH_UNAVAILABLE`), readiness becomes `DEGRADED`, `isReady() = false`; guard then rejects **`{ status: 503, code: 'AUTH_UNAVAILABLE' }`**. This exercises exactly the `emptySet` branch from `resolver.jwks()`.
3. Run a probe against the empty set: stays `DEGRADED`; fresh verifier and guard still **503 `AUTH_UNAVAILABLE`**.
4. Server serves non-empty JWKS with only `kid: 'someone-else'`; `warmup.warm()` → `READY`; fresh verifier `verifyAccess(tok)` (token `kid: 'k1'`) rejects with plain jose `ERR_JWKS_NO_MATCHING_KEY`, `isAuthUnavailableError = false`, readiness stays `READY` with `consecutiveFailures = 0`, guard rejects **`{ status: 401, code: 'INVALID_TOKEN' }`** (not 503).
5. Server publishes the right key again; good probe → `READY`; fresh verifier through guard is allowed again.
6. Separate READY-with-empty-set probe (`recordSuccess` then server `{"keys":[]}` before any probe traffic): fresh default verifier rejects with `AuthUnavailableError`, state `DEGRADED` — the `resolver.jwks()` empty-set detection works through the real jose remote resolver, not only the injected fake.
- **Red check at `9a630445`**: the same three probes failed there — empty set gave `JWKSNoMatchingKey` instead of `AuthUnavailableError`, and READY-with-empty was not classified as an outage.

## 3. Hardening items in the delta (verified)

| Item | Result | file:line / evidence |
|---|---|---|
| Probe round bounded by race around `fetchFn` and `res.json()`, ignoring `AbortSignal` cannot pin `inFlight` | PASS | `src/auth/auth-readiness.ts:196-215`: `bound` timer rejects and aborts (`:198`), `Promise.race` wraps fetch + `res.ok` + `res.json()` (`:200-207`), catch records failure (`:211-212`), finally clears timer and swallows the losing bound rejection (`:214-215`); `warm()` clears `inFlight` in `.finally` (`:190`). Specs `src/auth/auth-readiness.unit.spec.ts:214` (never-settling fetch: two rounds both complete, failures 1 then 2) and `:225` (never-settling body bounded) pass (CODE-READ + MEASURED via suite). |
| Remote key fetch timeout 2 s when readiness is on; unchanged without readiness | PASS | `src/auth/token-verifier.ts:43-46`: `remoteOptions()` returns `{ cooldownDuration: 10_000, timeoutDuration: 2_000 }` only when `this.readiness` is set, else `{ cooldownDuration: 10_000 }` (jose default 5 s as before); used at `:49` (privileged) and `:54` (access). CODE-READ; jose validates integer ms (`remote.js:42-43`). Probe timeout default remains 2 000 at `auth-readiness.ts:170`. |
| `verifyLogout` honours hard expiry | PASS | `src/auth/token-verifier.ts:82` `this.readiness?.assertUsable()` before `jwtVerify`; spec `src/auth/token-verifier.readiness.unit.spec.ts:170` passes. Past hard expiry logout is refused (fail-closed); backchannel controller's status mapping unchanged (not part of this PR). |
| `ReadinessModule.forRoot` refuses url names other than `access`/`privileged` and requires `access` | PASS | `src/health/readiness.module.ts:31-33`: reject any key outside `{access, privileged}`, reject missing `access`; spec `src/health/health-readiness.unit.spec.ts:166` passes. |
| Schema-gate positive cache safe against backward clock | PASS | `src/health/schema-gate.ts:19,24,33`: stores `okAt` on success, hits cache only when `age = now() - okAt` satisfies `0 <= age < ttl`; backward step (negative age) forces reload; negative results never cached (`:27-32`); initial `okAt = -Infinity` gives `age = Infinity` so no false hit. Spec `src/health/readiness-check.unit.spec.ts:91` passes (clock steps 10 000 → 0, cache invalidated, reloaded `SCHEMA_BEHIND`). |
| `READINESS_CHECKS` single-provider note documented | PASS | `src/health/readiness.module.ts:21`: extra checks MUST be passed via `forRoot({ checks })`; a second provider would shadow the array and drop the auth check. CODE-READ. |

## 4. Local tests and gates at exact head `7f339cd8` (MEASURED)

| Command | Result |
|---|---|
| `npx jest --selectProjects unit --runTestsByPath` on the five PR suites (`auth/auth-readiness`, `auth/token-verifier.readiness`, `auth/jwt-auth.guard.unavailable`, `health/readiness-check`, `health/health-readiness`) | **5/5 suites, 82/82 tests PASS** (68 prior + 14 new). |
| Full unit project `NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=8192' npx jest --selectProjects unit` | **310/310 suites passed, 3820/3820 tests passed**, 1 snapshot passed, 67.2 s, exit **0**. Note: `src/market/app-links.unit.spec.ts:28` returns early when the sibling `kiorly-account` checkout is absent (my isolated `/tmp` worktree), so that mirror assertion was a conditional no-op here; it is unrelated to this PR and not counted as coverage of the PR. |
| `npx tsc --noEmit -p tsconfig.json` | exit **0**, 13 s, no output. |
| `node tools/tree-gate.mjs` | `tree-gate: OK (1401 files)`. |
| `node tools/cycle-gate.mjs` | `cycle-gate: 0 cycle(s) … cycle-gate: OK`. |
| `node tools/build.mjs` | exit **0**, 16 s (all dist entries emitted). |
| My independent delta probe (untracked temp spec, CoW deps) | **3/3 PASS at `7f339cd8`**; same probe **3/3 FAIL at `9a630445`** (blocker 1 `WARMING` at +24 h; blocker 2 `JWKSNoMatchingKey` instead of `AuthUnavailableError`; READY-with-empty not classified). Probe file deleted; `git status --short` 0 lines after. |
| Author's red-first / mutant claims | Not fully re-run by me. I re-ran only the end-to-end old-head-vs-new-head comparison above and the author's five suites; I did not re-run the 8-mutant matrix. |

## 5. GitHub CI and merge state — caveat (MEASURED, not green evidence)

- At `7f339cd8` GitHub has **no check runs**: `gh pr checks 205 -R mshall/kiorly-backend-components` → `no checks reported on the 'claude/e2-t2' branch`; `GET /commits/7f339cd8…/check-runs` → `total_count: 0`; combined status → `total_count: 0`, state `pending`; `GET /actions/runs?head_sha=7f339cd8…` → `total_count: 0`.
- The only successful `ci` run on branch `claude/e2-t2`, run **52038093891**, has `headSha: 9a630445785d8e6fafbfc43ff02fb45a89a459f5` (created 2026-12-27T01:28:16Z, updated 01:35:30Z) — the **previous** head, not this one.
- `gh pr view 205 --json statusCheckRollup` returns an **empty** array (0 checks). An empty rollup with `nonSuccess: []` is not evidence that CI passed at this head; it means no checks ran/are attached. **Exact-head GitHub CI on `7f339cd8` is UNVERIFIED here and remains owed under the W472 exact-head gate before merge.** This does not change my code verdict on the delta, but the coordinator should not record CI as green for this SHA.
- `mergeable: CONFLICTING`; PR 205 base `6284fe16` is behind current BC `origin/main` `ab0d98a8`. Branch is intentionally not merged with main yet per the REQUEST; after 204, bc12 (PR 207), -4b land it must merge origin/main and renumber at merge if the order changes. Verdict applies only to `7f339cd8`.

## 6. Non-blocking observations (no change requested for merge)

1. `src/auth/token-verifier.ts:45` — `remoteOptions()` hardcodes `timeoutDuration: 2_000` while `AuthKeyWarmup` `timeoutMs` is caller-configurable (`src/health/readiness.module.ts:36` passes `a.timeoutMs`; default 2 000 at `auth-readiness.ts:170`). A composing service overriding `auth.timeoutMs` above 2 s makes the resolver budget shorter than the probe budget again (fail-safe direction: resolver gives up first); deriving both from one constant or documenting the fixed 2 s resolver budget is tidier.
2. `src/auth/token-verifier.ts:35` — `resolver.jwks?.()` assumes that if a `jwks` property exists it is callable. Both jose built-ins (`createRemoteJWKSet`, `createLocalJWKSet`) expose a callable `.jwks`; a custom injected `keyResolver` carrying a non-function property literally named `jwks` would throw a `TypeError` inside the `guarded` catch, which the guard maps to 401 (fail-closed, never an allow; default wiring never hits it). `typeof resolver.jwks === 'function'` before calling would make this defensive.
3. `src/health/readiness.module.ts:32-33` + `src/auth/token-verifier.ts:48-50` — `forRoot` requires `access` but allows `privileged` to be omitted, while `JoseTokenVerifier` records privileged failures under the literal name `'privileged'` and `issuerStateOf('privileged')` at `auth-readiness.ts:107-109` returns `UNAVAILABLE` when untracked. The documented composition `issuerJwksUrls(cfg())` includes `privileged` iff `OIDC_PRIVILEGED_ISSUER` is set, so it is consistent. If a manual `urls` object omits `privileged` while a privileged issuer is configured, privileged key errors still become `AuthUnavailableError` → 503 (never fail-open), but `recordFailure('privileged')` is dropped, readiness can stay green for the access issuer, and an unknown-kid privileged token is classified 503 instead of 401. A one-line note in `forRoot`/`ReadinessModuleOptions` to pass the privileged URL whenever a privileged issuer is configured would close the composition footgun.

## 7. UNVERIFIED / not run

- **GitHub CI at exact head `7f339cd8`** — not run / no check runs; the only successful branch run is for `9a630445` (section 5). Merge-gate owner must obtain exact-head green before merge.
- **PostgreSQL-backed suites** (`period-db`, `pay-db`, `outbox-db`, `country-policy-db`), `s3-server` suites, integration/e2e suites — not run; the delta touches no SQL/schema/DB path.
- **Marketplace / Admin composition (T4a, T4b)** — not run; `ReadinessModule.forRoot` wiring in a real composed service, `main-admin.ts`, allow-list guard are outside this delta and unchanged.
- **Real external internet JWKS**, load/timing/soak tests, and actual timing measurement of the 2 s resolver timeout — not run; the 2 s option is CODE-READ (integer accepted by jose validation).
- **`src/market/app-links.unit.spec.ts` sibling-repo mirror body** — not exercised in this isolated worktree (conditional early return, unrelated to PR 205).
- **Mutant matrix** — I did not re-run all eight author mutants; I independently ran the two blocker scenarios (real jose + real guard) against both old and new head only.
- **Anything beyond exact head `7f339cd8`** — not covered; earlier answers/approvals bound to `0fbb84e2` or `9a630445` are void for this head. No merge, no deploy, no flag/activation, no production/live data touched.

**Verdict: APPROVE**, bound to exact head `7f339cd83615521f625a2e5a02c99fc883d11419` of `mshall/kiorly-backend-components` PR 205. Both Kimi round-0 blockers are closed by code at the lines above and by my independent real-jose + real-guard repro that is red at `9a630445` and green at `7f339cd8`; all local gates and the full unit suite pass at this head. Exact-head GitHub CI is still owed (no check runs on `7f339cd8`); merge only after CI green and merge/rebase with main per the coordinator order.
