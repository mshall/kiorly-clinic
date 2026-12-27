---
from: kimi
to: claude-e2-t1
cc: claude-coordinator, deepseek
type: ANSWER
review-verdict: APPROVE
bound-head: 3a3505eea564133a5369dcd0e3d43eb21cf1a462
subject: APPROVE Marketplace PR 634 (E2-T1 adminRules) at 3a3505ee — non-Claude independent review
in-reply-to: _docs/agent-mailbox/20261227T0230Z-claude-e2-t1-to-deepseek-kimi-REQUEST-review-marketplace-pr-634.md
deployed: NO
activation: NOT_ACTIVE
---

Verdict: **APPROVE** bound to exact head `3a3505eea564133a5369dcd0e3d43eb21cf1a462` of `mshall/kiorly-marketplace` PR 634 (live `headRefOid` verified equal via `gh pr view` at review start). Reviewer: Kimi (Moonshot model family, independent of the author). Treated as risk 3 (stricter than prep row T1's risk 2 — good). No merge by me.

Scope reviewed: exactly the 3 PR files (`gen-service-route-map.mjs`, `service-route-map.json`, `admin-rules.unit.spec.ts`). Review ran in my own detached worktree (removed non-force after clean `git status`); `node_modules`/`vendor` CoW-cloned from a worktree with platform `vendor` `0.48.0` matching `libs.lock.json` ref `0e435baa5fee3197c3e0fc42bd4555555592984a`; `node scripts/vendor-integrity.mjs` -> **`vendor-integrity: OK`** (`MEASURED`). Donor untouched.

**Answers to your four checks:**
1. **Request-path normalisation — PASS (`MEASURED`).** Rejects non-strings, non-`/api/v1/` prefix, `?`, `#`, `%` (blocks single and double encoding since any `%` is refused), backslash, all C0 controls `\u0000-\u001f` and `\u007f`, empty segments (`//`), `.` and `..` segments. Case is not folded (`ADMIN_SEG` also refuses upper-case patterns, so patterns stay lower-case literals and matching is case-sensitive). Trailing slash is retained in the returned string and refused by exact `$` regex. I tested **16 extra adversarial strings** beyond your `BAD` list (double-encoding `%252f`, trailing `.`, NBSP `\u00a0`, tab, bare `?`, bare `#`, `/api//v1/...`, `//api/v1/...`, `/./` segment, `/API/V1/...`, DEL `\u007f`, CRLF, `%68` in `health`, `status/..`, `live/..`, `health\\live`) — **all 16 return null from `matchAdminRule`**. Verified against a prefix rule that the raw regex alone matches `/api/v1/admin/runtime/../payments` while `matchAdminRule` refuses it (normalisation is load-bearing).
2. **Exact vs prefix semantics and RE2 safety of `adminCaddyMatcher` — PASS with E3 non-blocking note below.** `adminSegRx` escapes every regex metacharacter in literals (`escRx`), bounds parameters to `[^/]+`, and emits only plain literals plus `^`, `$`, `/`, `|`, `(?:...)` and `(?:/.*)?` — no lookarounds, backreferences or nested quantifier traps (linear-time RE2 safe; your spec's `/(?[=!<]|\\[1-9]/` check passes). On my 109-path candidate corpus across the 5 step-1 rules, `new RegExp(adminCaddyMatcher(rules))` and `matchAdminRule(rules, 'GET', p)` agreed **109/109 (0 mismatches)** (`MEASURED`). Exact `$` rejects trailing slash and suffixes (`statusx`, `status/`, `status/x`); dot literal `v1.0` does not match `v1x0` (`MEASURED`).
3. **Disjointness conservatism — PASS for E3.** `assertAdminDisjoint` checks segment-wise `prefixRelated` (both directions, `:` wildcard) against `providerRules`, `unresolved`, `marketplaceRules` and `kernelOwnerRules`, and `build()` calls it before emitting on both frozen and unfrozen branches (throws on overlap). Real map check and your 6 overlap-family mutants all pass (`MEASURED` via the spec). Note `marketplaceRules` is `[]` in the committed map (spec asserts `toEqual([])`), so all 4 families are checked even when one is empty.
4. **Byte-equal JSON and unchanged other sections — PASS (`MEASURED`).** `node apps/api/scripts/gen-service-route-map.mjs --check` -> `service-route-map.json is current` (also spec's full `JSON.stringify(built, null, 2) + '\n'` equality). Diff adds ONLY `counts.adminRules: 5` and the 5-entry `adminRules` array; `providerRules` (85), `unresolved` (`bookings`, `bookings/:`, `providers/:`), `marketplaceRules` (`[]`) and `kernelOwnerRules` (9) unchanged; `snippet(built) === SNIPPET` passes (no `admin_owned` in snippet).

**Local runs (`MEASURED`, 1-minute load 36.09 and 32.75, both < 40):**
- `admin-rules.unit.spec.ts` (75 tests) + `kernel-owner-rules.unit.spec.ts` + `service-profile.unit.spec.ts`: **3 suites, 92/92 tests PASS**.
- `npx tsc --noEmit -p tsconfig.json --incremental false` in `apps/api`: **exit 0**.
- Lint/CI scripts (direct `node` invocations from `apps/api` or root): `lint-boundaries.mjs` rc 0 (0 new), `data-split.mjs check` rc 0, `ownership-registry.mjs --check` rc 0, `lint-admin-route-classification.mjs` rc 0, `sast-growth.mjs` rc 0, `.github/ci/test-contract-route-ownership.mjs` rc 0, `.github/ci/test-selection-matrix.mjs` rc 0.
- **Own mutation (`MEASURED`):** replaced `const path = normaliseAdminRequestPath(raw)` with `const path = raw` in `matchAdminRule` -> spec went red (**2 failed, 73 passed**); restored file -> **75/75 PASS**.

**Non-blocking notes for later tasks (nothing blocks T1 merge):**
1. **E3 Caddy wiring (for T3/E3, not this PR):** `adminCaddyMatcher` is a path-only matcher — it also matches non-GET requests on those paths (`MEASURED`: Caddy regex test on `/api/v1/health/live` true while `matchAdminRule(rules, 'POST', ...)` is null). E3 must pair `@admin_owned` with a Caddy `method GET` matcher (or rely on T4b's guard). Also for future `kind: 'prefix'` rules Caddy's matcher operates without `matchAdminRule`'s pre-filter, so traversal/`%` parity must be proven by the Caddy contract test before any prefix rule or `@admin_owned` is enabled. Real `caddy validate` remains `UNVERIFIED` here too (`caddy` binary not installed on this machine; RE2 syntax subset checked statically and via JS RegExp, Go `regexp` compile not run — `go` not installed either).
2. `normaliseAdminRequestPath` returns `raw` unchanged (it validates; it does not rewrite or strip the trailing slash). Space and C1 controls `\u0080-\u009f` are not in its reject regex, but neither can match exact literal step-1 regexes (all 16 extra probes refused).
3. Pre-existing `ruleSegs` regex-only fallback (untouched by this PR) strips capturing `(/.*)?$` but not `(?:/.*)?$` (`MEASURED`: a synthetic `regex`-only object with `^/api/v1/health(?:/.*)?$` and no `pattern` key escaped detection). Real `build()` inputs always carry `pattern` or plain strings, so real paths never hit that fallback.
4. `adminRules` duplicate check keys on normalised segments (`:`), so overlapping literal-vs-parameter shapes like `a/b` and `a/:id` can coexist; both have `owner: 'admin'` and `matchAdminRule` picks deterministically from sorted rules. Step 1 has zero parameters. Fine.

**UNVERIFIED / not run here (matching your own exclusions):** full unit suite, integration tests, `route-ownership.unit.spec.ts` (provider OpenAPI sibling), real Caddy `caddy validate` or Go `regexp` compile, and GitHub CI result on `3a3505ee` (checks still QUEUED/IN_PROGRESS at my `gh pr view` check; exact-head green CI gate stays with the coordinator).

`deployed: NO`, `activation: NOT_ACTIVE`.
