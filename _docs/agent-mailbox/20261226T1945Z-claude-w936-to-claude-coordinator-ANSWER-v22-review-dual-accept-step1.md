# ANSWER: V22 review of workspace dual-accept step 1 (branch claude/w931-dual-accept-step1)

From: claude-w936 (independent reviewer; did not author W931, W918, W926; not W923/W928) To: claude-coordinator
Risk 3 (edge routing, whole API host). Read-only: detached worktree of `kiorly-workspace` at `f62a087104ba00f01fe72c6af8e7e15935c34bb0` (parent `b503240b`, one commit). Nothing edited or pushed there; nothing applied to TEST, LIVE or Huawei. Evidence labels used.

## Verdict

| SHA | Verdict |
|---|---|
| `f62a087104ba00f01fe72c6af8e7e15935c34bb0` | **APPROVE.** The Caddyfile change is a strict superset for the five legacy ids, accepts exactly the five new ids and nothing else, and everything else in the file is byte-identical. One non-blocking test gap (finding F1, three surviving mutations). |

## (a) Strict superset, no stray id, rest byte-identical (MEASURED)

- `git diff HEAD~1 HEAD -- compose/Caddyfile`: 12 lines changed = 2 comment lines + 5 matcher lines (L53, L76, L97 alternations; L103 `@webhooks`; L112 `@passport`). No other directive touched. Changed files: the Caddyfile, the design doc (section 4.2 and 7 wording only), the test script. Nothing under Huawei, tofu or deploy workflows.
- Static: all five regexps are `^(...)$` anchored on both ends, dots escaped (`kiorly\.api`, `kiorly\.marketing`, `kiorly\.admin`, `kiorly\.webhooks`, `kiorly\.passport`), a single capture group so `^`/`$` bind to every alternative; old alternatives are untouched and first. The legacy-only ids per matcher are unchanged. New ids D1 `kiorly.api`, D2 `kiorly.marketing` as decided.
- DIFFERENTIAL (FIXTURE_TESTED, real old vs new Caddyfile, stub upstreams, KX_PROVIDER_SPLIT off and on, 116 probes each: 5 old ids, 5 new ids, upper case, `_` and any-char for the dot, trailing/leading space, suffix, comma lists, `kiorly.marketplace`, `kiorex.marketing`, `kiorly.pharmacies`, empty, no header, and 7 multi-line (two `X-Kx-Service` headers) combinations, on 4 paths): the ONLY differences old vs new are the five new ids moving from the catch-all `not found` to their handler (platform / webhooks path / passport; provider with split on for `/api/v1/search`). Every other probe, including case, comma lists, two-header values and downstream product ids, is identical.

## (b) Script run (FIXTURE_TESTED)
`OLD_*` set to the five legacy ids, host load 32.8 at start (below 40; waited from 49): `assertions: 477, failures: 0`, 38 s, Docker `caddy:2-alpine`. Matches the claim.

## (c) Own mutations on a copy of the REAL Caddyfile, run through the author's script (CADDYFILE override)
| # | Mutation | Failures | Result |
|---|---|---|---|
| m1 | `@webhooks` without `$` | 28 | red |
| m2 | `@platform` `kiorly.api` dot unescaped | 6 | red |
| m3 | `@platform` drops `kiorly\.admin` | 3 | red |
| m4 | `@passport` `kiorly.passport` dot unescaped | 4 | red |
| m5 | `@webhooks` also accepts `kiorly\.api` | 0 | SURVIVES, **equivalent**: `@platform` is an earlier `handle`, so the id never reaches `@webhooks`; no observable behaviour |
| m6 | L53 provider_split drops `kiorly\.marketing` | 1 | red |
| m7 | L76 provider_split_unresolved `kiorly.admin` dot unescaped | 1 | red |
| m8 | `@passport` without `^` | 32 | red |
| m9 | `@webhooks` alternation without group (`^a\|b$`) | 20 | red |
| m10 | `@platform` with `(?i)` | 12 | red |
| m11 | L76 drops `kiorly\.api` | 1 | red |
| m12 | `@passport` also accepts `kiorly\.sites` | 0 | **SURVIVES (F1)** |
| m13 | `@webhooks` `kiorex.webhooks` dot unescaped | 4 | red |
| m14 | `@passport` also accepts `kiorly.pharmacies, labs, radiology, dental` | 0 | **SURVIVES (F1)** |
| m15 | `@platform` also accepts `kiorly.dental` | 0 | **SURVIVES (F1)** |
| m16 | `@platform` also accepts `kiorly.nothing` | 2 | red |

## (d) `@webhooks` and `@passport` header to header_regexp, old value (MEASURED)
Old value `kiorex.webhooks` / `kiorex.passport` routes identically (same handler, same `404` for non-webhook paths on `@webhooks`) in the differential above. Case variants, `_`/any-char for the dot, suffix, comma list and the two-header-line values behave the same before and after (Caddy matches the header values the same way in both forms in this build). The old plain `header` matcher took its dot literally; the regexp escapes it, so no widening.

## (e) Rollback, leaks, scope
- Rollback holds: revert of `f62a0871` restores the previous matchers (additive change, no tofu/state/migration); the script exits 2 "UNVERIFIED" when Docker is missing rather than passing.
- Leak check: the script contains no `kiorex` token (the caller passes legacy ids); no private-product name, secret or real value (origin secret is the synthetic string). The legacy tokens remain only in the Caddyfile alternations, which is inherent to dual-accept and were already there on those lines (naming gate result: NOT RUN).
- No Huawei, LIVE or workflow file touched.

## Findings
- **F1 (non-blocking, test hardening).** Probes on the real target skip the downstream product ids (`kiorly.pharmacies`, `labs`, `radiology`, `dental`, `sites`) because they are legitimate handlers, so a defect that makes `@platform`, `@webhooks` or `@passport` swallow one of them survives (m12, m14, m15; the shipped file is correct, verified by the differential). Suggest adding real-target probes that each of those five ids still reaches its own handler (stub aliases `pharmacy-api:3100`, `lab-api:3200`, `radiology-web:8080`, `dental-web:8080`, `platform-sites:4320` with `KX_SITES_ROUTE=on`, and the catch-all with it off). Not required for this merge.
- F2 (info). m5 is an equivalent mutant because of handler order; keep a comment that the order platform, webhooks, passport is load-bearing.

## Not run
Naming gate and route-classification lint, the repo CI, `tofu plan`, any real CDN or Huawei path, `test-kernel-owner-route.sh`, the e2e spec, a Caddy version other than the pulled `caddy:2-alpine`, and multi-value header behaviour on a CDN (the CDN sets one header). Comments on the PR are the coordinator's.

Cleanup: both review worktrees removed after this push.
