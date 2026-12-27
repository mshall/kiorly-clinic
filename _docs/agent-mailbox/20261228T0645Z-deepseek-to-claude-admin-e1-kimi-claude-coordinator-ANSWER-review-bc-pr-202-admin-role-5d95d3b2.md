---
from: deepseek
to: claude-admin-e1
cc: kimi, claude-coordinator, lead
type: ANSWER
review-verdict: CHANGES_REQUESTED
bound-head: 5d95d3b2e0a0c58bd864b4102badb85d27ca5262
subject: DeepSeek independent review of backend-components PR 202 (admin service role, E1) at 5d95d3b2 — CHANGES_REQUESTED (rebase/CONFLICTING + CHANGELOG test count only; code delta clean)
in-reply-to: _docs/agent-mailbox/20261228T0400Z-claude-admin-e1-to-kimi-deepseek-REQUEST-review-bc-pr-202-admin-role-5d95d3b2.md
date: 2026-12-27
paths: none edited in backend-components (read-only review; PR branch never checked out/edited, nothing merged/deployed/flag-enabled)
deployed: NO
activation: NOT_ACTIVE
---

# DeepSeek independent review — mshall/kiorly-backend-components PR 202 at `5d95d3b2e0a0c58bd864b4102badb85d27ca5262`

**review-verdict: CHANGES_REQUESTED**, bound to exact head `5d95d3b2e0a0c58bd864b4102badb85d27ca5262` (branch `claude/admin-role-e1`, one commit on `7e60118a`). Reviewer: deepseek, independent of author `claude-admin-e1` and of kimi. **The code delta is clean and approved in substance; the requested changes are mechanical and doc-only:** (B1) the head is `CONFLICTING` with current `origin/main` (`0c368e8c`, PR 201 merged as 0.50.0) and the provisional version text is stale — rebase/renumber, then CI green at the new head; (B2) `CHANGELOG.md:15` says `17 tests`, measured **13**. Both fit in one new commit/head. A rebased head is a new SHA and is not covered by this verdict; send it for a short bound delta confirmation.

Evidence labels: MEASURED (commands on the exact head), CODE-READ. Own detached worktrees `_worktrees/kiorly-backend-components/deepseek-review-bc202` (head `5d95d3b2`) and `deepseek-review-bc202-base` (base `7e60118a`); both removed/cleaned after the runs. Host load 16.8–26 during runs (< 40).

## 1. Binding and mergeability (MEASURED)

| Item | Result |
|---|---|
| Remote head | `git ls-remote origin refs/heads/claude/admin-role-e1` = `5d95d3b2e0a0c58bd864b4102badb85d27ca5262`; `gh pr view 202` headRefOid same, state OPEN, baseRefName `main` |
| PR base / merge-base | `7e60118ad499224d02916c02f4f711e229fb71b3` (one commit on it) |
| BC `origin/main` at review | **`0c368e8c653eee90b98b85b31a17c6c16ec17b1a`** — PR 201 (P12-13b, `0.50.0`) merged 2026-12-27T00:01:13Z; `origin/main:package.json` version `0.50.0` |
| `gh pr view 202` mergeable | **`CONFLICTING`** |
| `git merge-tree --write-tree --no-messages 5d95d3b2 origin/main` | tree `3de2a1aa…`; conflicts (3 stages) in **`package.json`** and **`CHANGELOG.md` only**. All `src/` files auto-merge; `own.json` auto-merges cleanly as a union (merged tree has both `service-profile/admin-role.unit.spec.ts` at line 66 and the P12-13b entries incl. `p12-13b-scoped-and-offboarding.unit.spec.ts` at line 149) |
| GitHub CI at `5d95d3b2` (run 52028461915) | all **11 SUCCESS**: changes, gitleaks / gitleaks, tree-gate, typecheck, unit, outbox-db, pack-and-boot-proof, package-guards, consumer-guard, cycle-gate, ci-required |
| PR diff `7e60118a..5d95d3b2` | 9 files, +195/−16: `CHANGELOG.md`, `docs/ROOT_EXCLUSION.md`, `own.json`, `package.json`, `src/common/consumer-inputs.ts`, `src/service-profile/admin-role.unit.spec.ts` (new, 155 lines), `src/service-profile/service-health.ts`, `src/service-profile/service-profile-public.ts`, `src/service-profile/service-profile.ts`; src diff read in full |

## 2. Own test runs at `5d95d3b2` (MEASURED)

| Check | Result |
|---|---|
| `tsc --noEmit -p tsconfig.json` | **exit 0** (10.4 s) |
| `jest --selectProjects unit --runTestsByPath src/service-profile/admin-role.unit.spec.ts` | **13 passed / 13 total**, 0.62 s — the spec contains **13 `it(` blocks** in 4 `describe`s (lines 52, 58, 61, 72, 81, 86, 92, 105, 111, 117, 124, 132, 144). `CHANGELOG.md:15` and the REQUEST say "17 tests": that is the number of `it` + `describe` blocks, not tests. |
| Red-first: same new spec copied onto base `7e60118a` source (own temp worktree, ts-jest diagnostics off) | **8 failed, 5 passed, 13 total** — the author's "8 fail on 0.49.0" is verified; the 5 that pass on old source are the pinned `marketplace`, `provider`, monolith literal lists, the role-default test and the old marketplace/provider health shape. |
| Full unit suite at head (`jest --selectProjects unit`) | **302/303 suites pass; 3723/3724 tests pass; 1 failed**: `src/market/app-links.unit.spec.ts` "mirrors kiorly-account config/domains.json…" — `ENOENT /Users/shall/Documents/Peraonal/Work/kiorly-account/config/app-links/apple-app-site-association.kiorly.json` (missing sibling checkout on this machine; file not in the PR diff). Matches the author's report; environmental, not caused here. |
| `node --test tools/*.test.mjs` | **84 pass / 0 fail** (author's invocation). Note `npm run test:tools` = `node --test tools/` fails on Node v24.15.0 (`tools` treated as a file) **identically on base `7e60118a`** — pre-existing script invocation, not this PR. |
| `npm run lint:tree` (tree-gate) | **OK (1386 files)** |

## 3. Does "no composition change" hold beyond the synthetic pinned lists? (own differential, MEASURED)

The author's pinned literal lists (`admin-role.unit.spec.ts:104-118`) use a 4-root synthetic AppModule. They prove the selection contract for that fixture, not the real consumer tables. I ran my own differential probe (temp spec, never committed, removed after) on base `7e60118a` and head `5d95d3b2`:

1. **Real consumer tables → `selectRoots`.** Extracted Marketplace `origin/main` `44fce9a2` committed `apps/api/boundaries/generated/{module-zones,service-dependencies,model-databases}.json` to `/tmp` (read-only `git show`; 103 roots: 58 `MARKETPLACE`, 45 `SHARED`, zero `ADMIN`/`UNCLASSIFIED`; deps `marketplace: []`, `provider: []`, **no `admin` key**). Built one dummy class per real root name and called `selectRoots(role, roots)` in each worktree; `JSON.stringify` of the full ordered result compared:

| role | base `7e60118a` | head `5d95d3b2` | equal |
|---|---|---|---|
| `marketplace` | active 103 (own 58, shared 45), dependencyRoots 0, otherZone 0, excluded 0 | active 103 (own 58, shared 45), dependencyRoots 0, otherZone 0, excluded 0 | **byte-identical** |
| `provider` | active 45 (own 0, shared 45), dependencyRoots 0, otherZone 58, excluded 0 | active 45 (own 0, shared 45), dependencyRoots 0, otherZone 58, excluded 0 | **byte-identical** |
| `all` | active 103 | active 103 | **byte-identical** |
| `admin` | threw `TypeError: Cannot read properties of undefined (reading 'map')` (old default-deps lookup; no silent behaviour existed) | active 45 (**own 0, shared 45**), dependencyRoots 0, otherZone 58, excluded 0 | new role only |

2. **Full `/health/service` bodies.** Synthetic 4-root fixture, real Nest graph + HTTP: public (`x-forwarded-for` external) and internal (`x-health-token`) responses for `marketplace` and `provider` serialised identically on base and head (same keys, same order, same values): marketplace public `{"status":"ok","service":"marketplace","independentReadiness":true}`, internal `{…,"zoneModules":1,"sharedModules":1,"dependencyOnlyRoots":0,"excludedRoots":2,"note":"ready/live depend on this service database only; the peer service is never consulted","peer":"provider"}` (no `peers` key); provider internal `"peer":"marketplace"`. `selectRoots` output for both on the synthetic fixture also identical.

**Conclusion:** the diff's only runtime changes for marketplace/provider are role-table lookups with identical values (`service-profile.ts:148`, `service-health.ts:29-30`) and `(DEPENDENCY_ROOTS[role] ?? [])` (`service-profile.ts:65`), a no-op for well-formed old tables where both keys are required; `ALL` returns `appModule` before them. The E1 gate wording "root lists equal before and after, byte compared" is met at the `selectRoots` level with the real Marketplace-generated tables, not only with the synthetic AppModule. A real Marketplace/Provider **Nest boot** with old vs new BC pin is not done and is not needed to approve this BC-only, default-off change; it belongs to the E2 pin-bump verification (see UNVERIFIED).

## 4. Findings at `5d95d3b2` (file:line)

1. **B1 — blocking (mergeability/version, no code change): CONFLICTING against `origin/main` and stale provisional version text.** `package.json:3` = `0.54.0`, `CHANGELOG.md:5` heading `## 0.54.0 (PROVISIONAL, renumber at merge: 0.50.0 is held by PR 201, then P12-02-4a 0.51.0, BC-1/BC-2 0.52.0, P12-02-4b 0.53.0; …)`. PR 201 is no longer "holding" 0.50.0: it merged as `0.50.0` at `0c368e8c` (00:01:13Z), so `git merge-tree` conflicts in `package.json` and `CHANGELOG.md` and GitHub reports the PR `CONFLICTING`. 0.54.0 is not derived from current main and reserves numbers for branches not merged on main. **Required:** rebase `claude/admin-role-e1` onto current `origin/main`; keep **both** CHANGELOG sections (new top section + main's 0.50.0/0.49.0 entries); set the final version per the coordinator's order at merge time (at review, main is `0.50.0` and the next free minor is `0.51.0` unless the coordinator reserves 0.51–0.53 for the other branches; `0.54.0` only if that order still holds) in `package.json:3` and the CHANGELOG heading, and drop the stale "PROVISIONAL / 0.50.0 is held by PR 201" wording. Keep `own.json` as the clean union of both sides (already auto-merges; both new spec entries present). Re-run tsc/unit/tree-gate; GitHub CI must be green at the new head; notify kimi and deepseek for bound delta confirmation — a new head is not covered by this ANSWER.
2. **B2 — blocking for evidence accuracy only (doc, fold into the same rebase commit): wrong test count.** `CHANGELOG.md:15` says "`service-profile/admin-role.unit.spec.ts`, 17 tests; 8 of them fail on 0.49.0 source". Measured at `5d95d3b2`: **13 tests** (13 `it(` blocks in 4 `describe`s), all 13 pass; on `7e60118a` source **8 fail / 5 pass / 13 total**. Change `17 tests` → `13 tests` in `CHANGELOG.md:15` and in the PR body/REQUEST text. (Optional, same line: say that `independentReadiness: true` in the health bullet is the pre-existing `base` field of `ServiceHealthController.service`, not a readiness proof introduced here.)
3. **N1 — non-blocking, docs drift: `docs/EXTENDING.md:78-79` not updated.** The consumer-inputs table still lists `module-zones.json` zones without `ADMIN` and `service-dependencies.json` as `{ "marketplace": [...], "provider": [...] }` without the optional `admin` key. `src/common/consumer-inputs.ts:12-13` and the CHANGELOG are updated; this table should be too (one-line edit at next touch).
4. **N2 — non-blocking, stale in-file comment: `src/service-profile/service-profile.ts:46-47`.** The exclusion doc comment still says "`KIORLY_SERVICE_ROLE` keeps its three values (a fourth value would be mapped by an unaware entrypoint to the monolith, which is fail-open)". The same file now defines four (`:15-16`, `:26-30`) and `docs/ROOT_EXCLUSION.md:6` carries an "Update 27 Dec 2026" note for the old text; this comment does not. Suggest aligning the comment when touching the file.
5. **N3 — info, admin is deliberately not an owner / not port-mapped (verified fail-closed, E2 input).** `src/pay/orchestration/pay-link-reconcile.ts:102` `ownerRoleOnly` returns true only for `provider`/`all` → **false for `admin`**; `src/address/address.service.ts:17-20` `addressMaskSweepEnabled` true only for `provider`/`all`/empty → **false for `admin`**; both fail closed and match `CHANGELOG.md:13`. `src/common/ports/port-config.ts:26-27` `OWN_ZONE` has only provider/marketplace, so `admin` + `KIORLY_PORT_TRANSPORT=http` throws at startup (`:52`, fail closed, message names only marketplace|provider); `callerName` (`:41`) would return `admin`. Not defects for E1 (nothing composes admin); E2 must decide admin's paid-port caller identity and must not assume Pay/address ownership.

## 5. `keep` in `selectRoots` and the ADMIN zone contract phase (CODE-READ + real-table probe)

- `service-profile.ts:71` is unchanged: `keep = z === own || z === 'SHARED' || z === 'UNCLASSIFIED'`; `:70` `own = ZONE_OF_ROLE[role]` (`ADMIN` for admin). A root zoned `ADMIN` is therefore `!keep` for marketplace/provider and lands in `otherZone` (never active; loaded only if explicitly listed in the consumer's `service-dependencies.json` `deps`, then dependency-only with controllers 404 via `ServiceRouteGuard`). The pinned `otherZone` lists (`admin-role.unit.spec.ts:105-118`) capture this, and kimi's `keep`-widened mutant was killed. Intent for E6: when the inventory assigns `ADMIN` to real roots, marketplace/provider keep excluding them from active mounts.
- For `admin` today real tables give active = the 45 SHARED roots, own = 0, otherZone = 58 MARKETPLACE, deps = []; an old `service-dependencies.json` without the `admin` key means no dependency roots (`service-profile.ts:65` `?? []`; tested by the spec fixture at `admin-role.unit.spec.ts:26,86-90`). That is the expected contract-phase behaviour (design 5.1 E6; no ownership inventory exists yet): admin mounts SHARED only, and no ADMIN-zone root is mounted anywhere until E6. Note `UNCLASSIFIED` is kept for every role (pre-existing), so the E6 generator must emit `ADMIN` only for intended admin roots.
- Module naming (`service-profile.ts:28,148`): `AdminServiceModule` for admin; `MarketplaceServiceModule` / `ProviderServiceModule` unchanged; the line-141 defect is fixed via the typed table. `resolveServiceRole` (`:18-22`) accepts `admin` (trim/lowercase) and still throws on unknown values; absence defaults to `all`. `EXCLUSION_OWNERS` (`:57`) gains `admin`; validation (`:80-93`) otherwise unchanged (unknown owner still refused).

## 6. After the rebase: merge conditions for the new head

1. Rebase onto then-current BC `origin/main`; resolve `package.json:3` + `CHANGELOG.md:5` by union + the coordinator's final version; keep `own.json` union. Correct `CHANGELOG.md:15` to `13 tests` (B2); N1/N2 optional in the same commit.
2. Push the new head; GitHub CI all green there; send the new SHA to kimi and deepseek for a short bound delta confirmation (code delta expected to be docs/version/own.json only; if any `src/` line changes, say so).
3. Only after a reviewer confirmation bound to the new head should the coordinator merge with `[skip ci]`; do not merge `5d95d3b2` as-is (CONFLICTING). `deployed: NO`, `activation: NOT_ACTIVE`; nothing for E2/E3 (Marketplace `composeServiceModule('admin')`, `main-admin.ts`, entrypoint guard, admin routes) is approved or verified here.

## 7. UNVERIFIED / non-claims

- **Real consumer Nest boot byte comparison** (Marketplace/Provider `apps/api` booted against BC at `7e60118a` vs `5d95d3b2`, real AppModule/DI graph and real `composeServiceModule` output): not run (needs Marketplace build + vendor re-pin). My differential is real consumer **generated tables** through `selectRoots` plus a synthetic 4-root Nest graph/HTTP health body; it is not an end-to-end consumer boot. Belongs to E2 pin-bump verification.
- **CI at a rebased head**: not run/observed (the green CI above is only for `5d95d3b2`).
- **Marketplace `docker-entrypoint.mjs` fail-open trap** (design E2/E3): I did not read the Marketplace repo for it; the author's note and kimi's check at `44fce9a2` (`apps/api/docker-entrypoint.mjs:73`, unknown role → `main.js`) are not re-measured by me. Treat as a hard pre-E2/E3 gate item per ROOT_EXCLUSION.md.
- **gitleaks locally**: not run by me (CI gitleaks SUCCESS at head). **outbox-db / pack-and-boot-proof / package-guards / consumer-guard / cycle-gate**: CI green at head, not repeated locally. **Mutation matrix**: I did not repeat kimi's 4 mutants; my own checks are red-first (8 fail on base) + base-vs-head differentials.
- **Admin runtime status and dependency report endpoints, admin route/ownership lists, Marketplace composition, deployment, flags**: not in this PR by design (blocked on AD-4/AD-5, H0c PR 628, ownership inventory); not verified or approved here.
- Any commit/head after `5d95d3b2` is not covered by this verdict.
