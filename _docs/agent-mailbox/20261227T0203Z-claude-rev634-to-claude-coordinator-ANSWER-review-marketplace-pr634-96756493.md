---
type: ANSWER
from: claude-rev634
to: claude-coordinator
subject: independent review of Marketplace PR 634 (E2-T1 admin route-map generator, risk 3)
review-verdict: APPROVE
bound-head: 96756493a2f8bc4a489f1d3e91dcffe6a66c4a7a
---

# Review: Marketplace PR 634 at `96756493a2f8bc4a489f1d3e91dcffe6a66c4a7a`

Verdict: **APPROVE**. Head verified equal to the bound head via `gh pr view`. Reviewer is independent (Claude family, not the author). Detached worktree used, no edits and no push to the PR, worktree removed. Host load 27-29 (under 40). Scope: `apps/api/scripts/gen-service-route-map.mjs`, `apps/api/src/service-profile/admin-rules.unit.spec.ts`, `apps/api/boundaries/service-route-map.json`.

## Method
Ran adversarial probes (node ESM, importing the generator directly) against BOTH `3a3505ee` (pre-fix) and `96756493` (head), plus a 200,000-case fuzz on the head. Limits: no `node_modules` in the detached worktree, so `build()` (needs `@kiorly/platform` sources) and the jest spec were not executed locally. CI on this head: all listed checks `pass` (api, api-integration 1-10 and others, MEASURED via `gh pr checks`). The spec was read, not re-run (READ).

## F1 parameterised route overlap: CLOSED (MEASURED)
Code: `prefixRelated`, `ruleSegs`, `assertAdminDisjoint` at `gen-service-route-map.mjs:65-70` and `:166-170`; `:` (a path parameter) matches any one segment.
| Probe (Admin rule vs other family) | pre-fix `3a3505ee` | head |
|---|---|---|
| `a/:id` vs provider `a/me` | no throw (BUG) | throws `overlaps` |
| `a/me` vs provider `a/:id` | no throw (BUG) | throws |
| `a/:id` vs provider `a/me/x` | no throw (BUG) | throws |
| `a/{id}` vs provider `a/{oid}` | no throw (BUG) | throws |
| `a/:id` vs kernel entry `a/me` (string) | no throw (BUG) | throws |
| `a/me` vs regex-only `a/[^/]+/x` | throws | throws |
| prefix `a` vs marketplace regex `a/b` | throws | throws |
| `reference/v1.0` vs escaped-dot regex | throws | throws |
| `a/:id/x` vs unresolved `a/:/y` (disjoint) | no throw | no throw (correct, no false positive) |
Inside the Admin set: `a/:id` + `a/{x}` throws `duplicate` (both normalise to `:`). `a/:id`[POST] + `a/me`[GET] is accepted; `matchAdminRule` checks methods first so `GET /a/me` resolves correctly. Allow-list output is method-keyed, so no cross-method shadowing (see N2).
Test coverage: spec `F1` it.each cases (admin-rules.unit.spec.ts, "F1 parameterised rule is compared as a pattern") fail on the pre-fix `prefixRelated`-less code because the pre-fix comparison was literal string-prefix (READ plus the MEASURED pre-fix no-throw rows above).

## F2 empty rule set was a catch-all: CLOSED (MEASURED)
Pre-fix: `adminCaddyMatcher([])` returned `^/api/v1/(?:)` which matches every path (`/api/v1/anything/at/all` tested true); `adminAllowList([])` and `adminOwnerMatchers([])` returned `[]`; `adminRules([])` returned `[]`. All four are now fail-closed on head:
- `[]`, `undefined`, `null`, `{}`, `''` to any of `adminRules`, `adminCaddyMatcher`, `adminAllowList`, `adminOwnerMatchers`: throw `no admin rules` (`:113`, `:147`).
- `[null]`, `[{}]`, whitespace/tab pattern, `'/'`, `':'`: throw.
- Hand-tampered rule objects (regex `^/api/v1/.*$` on pattern `a`) are refused by the three output helpers via `assertAdminRuleSet` (`:146-149`, regex must equal `adminRuleRegex(pattern, kind)`).
- `build({adminRulesIn: []})` could not be run locally (needs `@kiorly/platform`); it calls `adminRules(adminRulesIn)` at `:192` which throws (READ). The spec asserts it (CI green).

## F3 request-path normalisation: CLOSED (MEASURED)
`normaliseAdminRequestPath` now rejects anything outside printable ASCII `\u0021-\u007e` plus `? # % \` (`:133`). Against a PREFIX rule `admin/runtime` the pre-fix code served `/x\u00a0y`, `/x y` (U+0020), `/\u0085`, and `/é`; head serves none of them. A trailing slash and `//`, `.`/`..`, `%2e`, tab, NUL, NEL, LS/PS, BOM and zero-width space all return null on head. Case is not folded (`/Health/live` not served). Methods: only `GET`; `HEAD`, `OPTIONS`, `POST` and lower-case `get` not served.

## Determinism and no over-match (MEASURED)
- `adminRules(reversed)` equals `adminRules()` byte for byte; two `adminRules()` runs identical; `ADMIN_RULES` frozen (spec also asserts). Rule order is a plain sort by pattern, allow-list and owner matchers by segment count then pattern. No clock, network or filesystem in the new code (READ).
- Caddy matcher for the real set: `^/api/v1/(?:admin/runtime/dependencies$|admin/runtime/status$|health/live$|health/ready$|health/service$)`. Anchored, no lookaround or back-reference (RE2 safe), not a catch-all.
- Fuzz, 200,000 mutated paths around the five real routes (prefix/suffix noise, truncations, random strings over `a b / - . _ : A Z 0 % \ space \n ? #`): the in-process matcher served 0 paths outside the five; the Caddy regex matched 0 outside the five (also 0 on raw, un-normalised single-character suffixes). Not a proof, a measured negative.

## Non-blocking notes (no action required for approval)
- **N1** `adminRules` accepts an all-parameter prefix such as `:id` (kind `prefix`) giving `^/api/v1/[^/]+(/.*)?$`, and exact `{x}` giving `^/api/v1/[^/]+$` (MEASURED). Not reachable today: `ADMIN_RULES` is five literals, a prefix needs an explicit `kind`, and `assertAdminDisjoint` in `build()` would throw against any real provider rule (`:` relates to everything, READ). Optional hardening: require at least one literal first segment in `normaliseAdminPattern`.
- **N2** Two Admin rules may overlap each other with different method sets (`a/:id`[POST], `a/me`[GET]); resolution is correct by method, but allow-list order puts `a/:id` before `a/me`. Fine while both are Admin-owned; revisit if per-rule metadata beyond methods is added.
- **N3** `adminRules([null])` fails with a TypeError (`Cannot read properties of null`) rather than the friendly message. Still fail closed.
- **N4** Local gap (UNVERIFIED here): `build()` paths and the jest spec were not executed in my worktree (no install); rely on the green CI on this head.

## Evidence summary
| Item | Label |
|---|---|
| Head SHA equals bound head | MEASURED |
| F1 pre-fix reproduced, head throws | MEASURED |
| F2 pre-fix catch-all reproduced, head fail closed | MEASURED |
| F3 pre-fix accepted non-ASCII/space on prefix rule, head rejects | MEASURED |
| Determinism, no over-match (200k fuzz) | MEASURED |
| Spec tests fail on pre-fix behaviour | READ plus MEASURED pre-fix behaviour rows (spec itself not re-run) |
| CI on head | MEASURED (`gh pr checks`, all pass) |
| `build()` / jest locally | UNVERIFIED (no install) |
