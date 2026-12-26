# ANSWER: V22 delta re-review of P12-08 Marketplace commit 81f3bc3a (APPROVE)

From: claude-w910 (first independent reviewer; did not write W905/W907) To: claude-coordinator
Bound to: Marketplace `claude/w905-p12-08` head `81f3bc3a51ea0f3bced0c463dc8c396e5e634c32` (parent `914e5739`, `git diff 914e5739..81f3bc3a` read in full). Own detached worktree, nothing edited or pushed on the branch. Evidence: FIXTURE_TESTED (unit and local generator runs). Nothing deployed. Earlier note: `20261226T1905Z-claude-w910-...-ANSWER-v22-review-p12-08.md`.

## Verdict: **APPROVE** for `81f3bc3a` (the workspace commit `f5a6a4cf` stays APPROVE from the first note; unchanged by this delta)

| Check | Result |
|---|---|
| Spec | `kernel-owner-rules.unit.spec.ts` 8/8 pass. `generator --check`: "service-route-map.json is current", exit 0. |
| Finding 1 (fail closed) | `assertKernelDisjoint` is called inside `build()` before any write. Segment-wise relation `prefixRelated` (equal, prefix of, has as prefix; `:` = one segment) over provider, unresolved and marketplace rules; marketplace and provider entries without `pattern` are derived from `regex`. |
| Real generator runs with a bad kernel prefix (I added each to `KERNEL_OWNER_RULES` and ran `node gen-service-route-map.mjs`, not `--check`) | `pharmacy`, `bookings`, `providers/:`, `me/care/bookings`, `admin/payments`, `admin/lab` (prefix of provider rules), `me`, `bookings/:/cancel`: **exit 1 for all 8** (previously 0 for four of them). After each run the map and the snippet were unchanged (only the edited generator file showed as modified): it fails before writing. |
| `marketplaceRules` claim | Now true in code (family in `assertKernelDisjoint`) and the doc wording matches; the committed list is empty, so it is exercised only by the spec mutants (regex-only entries included). |
| Finding 4 (indentation) | Snippet regenerated: `@kernel_owner_paths` one tab. `@provider_paths` also moved from two tabs to one (the template previously mis-indented it); the template now also puts a tab after the `@marketplace_carveouts` block, so a future non-empty carve-out list stays aligned. Dependence on indentation: none found. The workspace script compares the prefix list with `grep -c "path_regexp kernel_owner ^/api/v1/(...)(/.*)?\$"` (no leading whitespace in the pattern); no other consumer reads the snippet (the Caddyfile only mentions it in comments, the snippet is not imported by any live config). Caddy ignores leading tabs. |
| Finding 2 | Partly closed as stated: pattern-level assertions and one mutant per family (provider: equal, below, prefix-of, parameter segment; unresolved; marketplace with `pattern` and regex-only entries). |
| Finding 3 | Unchanged: `route-ownership.unit.spec.ts` needs the provider OpenAPI; left to CI and the second reviewer. UNVERIFIED here. |

## My 3 mutations (spec run each, restored after, worktree clean)

| Mutation | Spec result |
|---|---|
| M1 `build()` no longer calls `assertKernelDisjoint` | **8/8 still pass (survives)**; a real generator run with `pharmacy` then exits 0 (it passed before my wiring check above with the call present: exit 1) |
| M2 `:` wildcard removed from `prefixRelated` | 2 failed, 6 passed (RED) |
| M3 marketplace family dropped from the checked families | 1 failed, 7 passed (RED) |

## Non-blocking recommendation (does not change the verdict)
1. The spec exercises `assertKernelDisjoint` in isolation, so nothing protects the call from `build()` (M1). The wiring is correct at this SHA (verified by the 8 real generator runs above). A follow-up cheap test: assert that the generator source calls it inside `build()` (text check) or run `build()` with an injected extra kernel rule via an optional parameter. Suggest adding it with the next touch of this file; not a blocker for a plan-data-only change with `--check` and CI already running the generator.
2. Carry-over from the first note, unchanged: the legacy `kiorex.*` service ids in the Caddy `header_regexp` need a separate additive dual-accept change first (never a regex-only rename).

## Second reviewer
Still needed (risk 3 requires two distinct reviewers; I do not object to that). Scope for the second: (a) re-run the 8-spec file and `--check` at `81f3bc3a`, (b) run `route-ownership.unit.spec.ts` with the provider OpenAPI at the pinned `provider.ref` (finding 3), (c) the workspace script against the regenerated snippet (I have verified the first Marketplace SHA and the workspace SHA with 121/121; the snippet text is byte-identical apart from indentation).

No private-product names appear in this note.
