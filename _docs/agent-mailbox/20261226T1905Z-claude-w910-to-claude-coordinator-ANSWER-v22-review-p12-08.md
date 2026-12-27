# ANSWER: V22 review of P12-08 (kernel-owner edge route, Marketplace plan + workspace Caddy block)

From: claude-w910 (first independent reviewer; did not write W905/W907) To: claude-coordinator
Risk 3, second distinct reviewer to follow. Read-only: own detached worktrees `kiorly-marketplace/claude-w910-review` (914e5739) and `kiorly-workspace/claude-w910-review` (f5a6a4cf); nothing edited or pushed on the reviewed branches. Evidence labels: FIXTURE_TESTED (local unit, local Docker Caddy), UNVERIFIED where stated. Nothing deployed.

## Verdicts

| SHA | Repo / branch | Verdict |
|---|---|---|
| `914e5739dd211c824b3d779958b1f37a47f91079` | Marketplace `claude/w905-p12-08` | **CHANGES** (one small additive fix, finding 1; rest is sound) |
| `f5a6a4cf7d9ed5889d113295a5ed4e5fe82adcba` | workspace `claude/w907-caddy` | **APPROVE** (non-blocking notes 5 to 7) |

## What was checked and held

| Check | Result |
|---|---|
| 9 prefixes are exactly the four modules | `routes()` scan: 47 operations in dirs help, policy, reference-catalogue, status; all 47 matched by the 9 rules (0 uncovered). 0 routes of any other dir captured, so `admin/internal/support/lookup` (ops) stays out; near-misses (`statusx`, `admin/policyx`, `support/other`) not captured. |
| Disjoint from provider / unresolved | Pattern-level check I ran against the 85 frozen provider rules and the 3 unresolved paths: 0 overlaps. `--check` exit 0 ("current"). |
| Caddy order and matcher | Block sits after `@provider_split` and `@provider_split_unresolved`, before `@platform`: a provider or both-zone path is taken by the provider handler first when the split is on, and a kernel prefix cannot capture a provider or marketplace path (none of the 9 is a provider prefix). Gated by `{$KX_KERNEL_OWNER_ROUTE:off} == "on"`, `header_regexp` limited to the three API ids, `@no_secret` and `/__health` handlers stay earlier. |
| Flag off changes no destination | Off: matcher false, falls to `@platform` (unchanged). On: same upstream `platform-api:4000` as `@platform`. Both verified by the 121 assertions (real file, 4 flag combinations). |
| `header_regexp` faithful to `@platform` | Same field and same regex text as `@platform`, `@provider_split`, `@provider_split_unresolved`. |
| Rollback notes | Correct and safe: Marketplace doc says revert commit (nothing reads the rules at runtime) and "never roll back after a dependent unmount without first pointing the default upstream back at the owner"; Caddy comment says set the flag off before removing rules. Consistent with design doc section on step order (never unmount before edge rules verified, never remove rules before re-mounting). |
| Marketplace unit spec | `kernel-owner-rules.unit.spec.ts` 6/6 pass (FIXTURE_TESTED). |
| Workspace script | `test-kernel-owner-route.sh <snippet>`: 121 ok, 0 failures, exit 0 (load 16 at start, Docker `caddy:2-alpine`). |

## Mutations on the Caddy block (script must fail; restored after each, worktree clean)

| Mutation | ok / FAIL | Exit |
|---|---|---|
| M1 wrong order (kernel block moved after the `@platform` handle) | 100 / 21 | 21 (RED) |
| M2 missing prefix (`support/policy` removed from the regex) | 118 / 3 | 3 (RED) |
| M3 flag default on (`:off` -> `:on`) | 120 / 1 | 1 (RED, caught only by the static default grep; behaviour is identical by design because both upstreams are `platform-api:4000`) |

The script is not vacuous.

## Findings

1. **(CHANGES, Marketplace) The generator does not fail closed against provider rules at pattern level; the docs and spec say it does.** `build()` only tests rules against routes found by the controller scan (marketplace and shared). Provider controllers are not in this repo, so a kernel prefix that is a provider prefix but has no scanned route passes silently. Measured by adding a rule to `KERNEL_OWNER_RULES` and running the generator (not `--check`): `pharmacy` (provider prefix) generated exit 0 and wrote a map plus a snippet that sends `/api/v1/pharmacy` to `platform-api:4000` ahead of the provider handler; `bookings` and `providers/:` (unresolved) and `me/care/bookings` the same. Only `admin/payments` threw (it has a scanned shared route). Because the kernel handler is emitted before `@provider_paths` in the snippet, a future bad prefix would steal provider traffic when the snippet is activated. Also `marketplaceRules` is never checked in `build()` although `Docs/P12_08_KERNEL_OWNER_ROUTE.md` and the spec title say it is. Today's 9 prefixes are safe (checked above). Fix (additive): in `build()`, for every kernel pattern throw if any provider rule, unresolved path or marketplace rule pattern is equal to, a prefix of, or has as prefix the kernel pattern (segment-wise, `:` matches one segment); add a unit mutant (kernel list plus `pharmacy` must throw), and correct the doc wording if the marketplace check is not added.
2. (non-blocking, Marketplace) `kernel-owner-rules.unit.spec.ts` "disjoint" test also relies on scanned routes only (same gap as finding 1); a pattern-level assertion against `providerRules` and `unresolved` would close it.
3. (non-blocking, Marketplace) `route-ownership.unit.spec.ts` (touched, +5/-2) could not run: needs the provider OpenAPI (`PROVIDER_OPENAPI`, no local `kiorly-provider-services` checkout). **UNVERIFIED** here; the second reviewer or CI should run it. A full-suite run in my worktree (node_modules symlinked from another worktree) showed 4 suites failing in unrelated places (for example `platform-package.unit.spec.ts` version 0.42.0 vs lock); treated as environment, not caused by this diff, but not proven.
4. (cosmetic, Marketplace) The generated snippet indents `@kernel_owner_paths` with two tabs (the template emits `\t` plus `\t`); harmless, fix with the template when finding 1 is touched.
5. (note, workspace) Header comment says "no override sets it yet": correct today (`KX_KERNEL_OWNER_ROUTE` appears only in the Caddyfile and the script). A TEST activation needs a compose override and stays a coordinator decision.
6. (note, workspace) The path list is a hand copy of the generated snippet. The script compares it with the snippet only when the snippet path is passed; CI should always pass it.
7. (note, workspace) Under the wrong-order mutation the static order check fires first; there is no live-traffic ordering test with the kernel stub distinct from `@platform` for the real file (the probe copy covers it). Acceptable.

## Legacy `kiorex.*` ids in the copied `header_regexp` (founder rule: no kiorex anywhere)

- The line `header_regexp X-Kx-Service ^(kiorex\.api|kiorex\.marketplace|kiorex\.admin)$` is **live production-relevant config, not a comment**: the same text already exists in `@platform`, `@provider_split` and `@provider_split_unresolved`, and in `deploy.sh` (case on `kiorex.api`, `kiorex.webhooks`, `kiorex.passport`) and in the new test script. The values are service ids injected by the CDN as the `X-Kx-Service` header; Caddy only matches what the CDN sends.
- W907's copy is faithful, so it is correct to keep it identical in this change; it adds a fourth occurrence but no new behaviour.
- **It must be renamed in a separate additive change, never by editing the regex alone.** Risk of renaming only the Caddyfile: the matchers stop matching what the CDN still sends, so `@platform`, the provider split and the kernel block all miss and every API request on those hosts falls to `handle { respond "not found" 404 }` (a full API outage on the host, not a partial one). Safe sequence (PROPOSAL): (1) additive PR: every matcher and `deploy.sh` and the script accept both old and new ids (`kiorex\.api|kiorly\.api` and so on), flags unchanged, tested with the 121-assertion script extended to both ids; (2) change the id registry / CDN header (founder-gated infrastructure change, TEST first); (3) after TEST evidence of 0 requests with the old id, remove the old alternatives. Not part of P12-08.

## Next
Author fixes finding 1 (and 2 and 4 if cheap) on `claude/w905-p12-08`; second reviewer re-reviews the new SHA, runs finding 3's spec with the provider OpenAPI, and may rerun the workspace script. No private-product names appear in this note. Housekeeping: my review worktrees are removed after this note is pushed.
