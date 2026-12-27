# P12 wiring PRs: merge order and a conflict-free `service-bootstrap.ts` hook (W980, 27 Dec 2026)

Status: **PROPOSAL, docs only.** No code, flag, gate, migration, route, config or deployment is changed; nothing was run, merged or deployed. No secret, no PHI, no real data. Public-safe.
Labels: STATIC (source or document read, not executed), PROPOSAL, UNVERIFIED, ESTIMATE. No AH-C2 criterion is marked MET.
Author `claude-w980` for `claude-coordinator`. Reads: Marketplace `origin/main` `9981d7d1` (`apps/api/src/service-bootstrap.ts`, `marketplace-flags-root.ts`, `boundaries/service-route-map.json`, `libs.lock.json`), Clinic `origin/main` task table `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` (W921 refresh), `P12_02_MESSAGELOG_WIRING_DESIGN_2026-12-27.md` (revision 5), W978 mailbox, W756 review of backend-components (BC) PR 186.

## 1. What exists at `9981d7d1` (STATIC)

- `service-bootstrap.ts` (85 lines) has **no exclusion function**. It calls `createServiceModule(role, serviceExtras(role))` once (line 69). `serviceExtras` returns one array (health, ports, search, owner clients, provider registry client, pay-owner port).
- The mechanism already exists in BC: PR 186 (merged, 0.42.0 chain) added an opt-in **4th argument** `exclusions: RootExclusion[]` to `createServiceModule`. It validates at compose time (unknown name, other-zone root, duplicate, empty reason, bad `servedBy`, any list under role `all`, an excluded root still imported by a mounted module: the error names the importer). No list means identical composition. Marketplace has **0** hits for `serviceRootExclusions` or `SERVICE_ROOT_EXCLUSIONS` (W978).
- Pin is `libs.lock.json` platform `75e4728b` (0.44.1), so **0.42.0 or later is already pinned**: P12-04, P12-06 and P12-07 need **no** pin bump. Only P12-02 -5a and -5d need one, because P12-02-4a (the `sendDirect` contracts) is not on BC main yet (W955 review CHANGES at `74a4aed`, DeepSeek delta review CHANGES).
- P12-08 is merged on Marketplace (PR 620 `e7a75dec` kernel owner route map, PR 622 `9981d7d1` wiring test): the edge rows for help, status, support policy, policy and reference catalogue exist as `kernelOwnerRules` (9 rules). P12-08 is the gate for **every exclusion**, so none of the four is blocked on it any more. (Workspace Caddy side: UNVERIFIED here.)

## 2. What each of the four PRs adds

| PR | Adds to `service-bootstrap.ts` | Adds elsewhere (shared files) | Needs | Pin |
|---|---|---|---|---|
| **P12-06** `ReferenceCatalogue` | one `RootExclusion` for the `reference-catalogue` root, `servedBy` owner (via the registry below) | `lint` line in `apps/api/package.json` for `check-reference-catalogue-readers.mjs` (W978, `e42b99ee`); `ownership-registry.json`; regenerated `service-route-map.json` check | P12-05 closed (Option A, no replica), P12-08 merged | none |
| **P12-07** `HelpArticleControl`, `StatusEvent`, `StatusProbe`, `SupportPolicy` | two `RootExclusion`s: `help` and `status`. The `status` root also holds `support/guest-tickets` and `admin/support` (dir `status` in `kernelOwnerRules`), so the importer check in BC must pass first | boundaries manifest; `ownership-registry.json` | BC 186 (merged), P12-08 merged | none |
| **P12-04** `PolicySetting` | the **only one that edits `serviceExtras`**: selects the replica or owner-route policy service in the composition root; plus a `policy` exclusion once readers are moved | `minorExponent` consumers (BC 188, 0.39.0, merged); `ownership-registry.json`; `libs.lock.json` unchanged | P12-03 closed, BC 186, BC 188 | none |
| **P12-02** `MessageLog`, steps -5a and -5d | **nothing** in the exclusion list. -5a swaps 8 send sites to `sendDirect`, -5d injects the partner-leads shim (call sites only). The exclusions of `CommsModule` and `MessagingOwnerModule` belong to -3b and -7, later | call sites, tests, `libs.lock.json`, `platform-package.unit.spec.ts` | -4a merged (and -4b for durable behaviour beyond the 4 minute default, -5a only) | **bump to the BC version that carries -4a** |

Design section 4 of P12-02 already says "whichever lands second takes a union merge"; W902 says one at a time. This note replaces that with a structural fix.

## 3. Conflicts between them (STATIC)

| Shared line or file | Touched by | Conflict kind |
|---|---|---|
| the `createServiceModule(...)` call (line 69) | every exclusion PR if each edits it | same-line, **real** |
| a single exclusion array literal | P12-06, P12-07, P12-02 -3b/-7 | adjacent-line, **real** |
| `serviceExtras` return array | P12-04 only | none among the four |
| `libs.lock.json` pin, `platform-package.unit.spec.ts` | P12-02 -5a, -5d (both bump) | same-line, **real** between the two |
| `ownership-registry.json`, `service-route-map.json`, `boundaries/generated/*` | all | **generated**: never hand-merge, merge `origin/main`, run the repo generator |
| `apps/api/package.json` `lint` line | P12-06 | single editor |

## 4. The minimal additive hook (the first PR, call it H0)

H0 is one small risk-1 Marketplace PR, merged **before** the others, alone:

1. In `service-bootstrap.ts`, add **one** exported function and change **one** line:
   - `export const serviceRootExclusions = (_role: 'marketplace', env = process.env): RootExclusion[] => excludeFromRole('marketplace', env)`;
   - line 69 becomes `createServiceModule(role, serviceExtras(role), <existing 3rd argument>, serviceRootExclusions(role))` (the third argument is whatever BC `service-profile.ts` takes at the pin; read it before coding, UNVERIFIED here).
2. New file `apps/api/src/service-exclusions/index.ts` with `excludeFromRole(role, env)`: concatenates the entries of **one file per relation** and returns `[]` today. **All four slot files are created in H0 as empty arrays** (`reference-catalogue.ts`, `help-status.ts`, `policy.ts`, `messaging.ts`), each exporting `readonly RootExclusion[]` with `servedBy`, a reason string and the P12 task id per entry.
3. One unit spec: with all slots empty the composition and the health body equal the pre-H0 ones (no `unmountedRoots`), and the function is the **only** place `createServiceModule` receives exclusions (static scan, so a later PR cannot bypass the registry).
4. No pin bump, no flag, no edge change, no behaviour change; rollback is a revert.

After H0 each wiring PR edits **only its own slot file** (plus its own tests and generated files). The `service-bootstrap.ts` line is never touched again, so no two PRs share a line. Entries are gated by a per-relation env flag read inside the slot file (default OFF, class A, TEST first), so merging the PR does not exclude anything on a running container; the probe-then-exclude order of P12-08 stays an operator step.

## 5. Merge order

| # | PR | When | Parallel with | Why |
|---|---|---|---|---|
| 0 | **H0** (hook, empty slots) | first, alone | none | creates the only shared lines; risk 1 |
| 1a | **P12-06** | after H0 | **P12-07** | slot `reference-catalogue.ts`; no pin; 0 production readers (W978) |
| 1b | **P12-07** | after H0 | **P12-06** | slot `help-status.ts`; no pin; both pairs only share generated files |
| 2a | **P12-04** | after 1a and 1b merged (build in parallel earlier) | the pin-bump PR and -5d | only editor of `serviceExtras`; money path, so merge and TEST-probe it alone |
| 2b | **P12-02 pin bump** (tiny, like PR 615) | after -4a is accepted and released in BC | P12-04 | one PR owns `libs.lock.json` and `platform-package.unit.spec.ts` so -5d and -5a carry no pin edit |
| 3 | **P12-02 -5d**, then **-5a** | after 2b (-5a also after -4b for durable behaviour) | P12-04 | call sites only; -5d first (1 site, S), -5a second |
| 4 | P12-02 -3b and -7 exclusions (`messaging.ts`) | later, after -3a | none | the only P12-02 steps that fill a slot; P12-08 already merged |

**Pair that can be built and merged in parallel with no shared line: P12-06 + P12-07** (after H0). **Second safe pair: P12-04 + the P12-02 pin bump / -5d** (different files; P12-04 never touches the pin). Build all in parallel if wanted, but **merge and deploy to TEST one at a time** (one deploy at a time, probe set before and after each).

If H0 is judged too small to stand alone, fold it into P12-07 (the first to land) and let P12-06 wait for it; this costs one PR of serialisation and nothing else.

## 6. Rules for the PRs behind H0

- Generated files (`service-route-map.json`, `boundaries/generated/*`, ownership registry output): merge `origin/main`, regenerate with the repo script, never hand-merge.
- A slot file is owned by its relation; a PR that needs to change another slot sends a mailbox REQUEST instead.
- Each exclusion entry carries `servedBy` and the P12 id; BC's importer check is the safety net (an excluded root still imported by a mounted module throws at compose time and names the importer). Run it in the PR's unit spec on the marketplace role.
- Rollback per PR: set its flag OFF or remove its slot entry (exclusion first, then edge rows, as P12-02 section 8 says); TEST only.
- Reviews: H0 risk 1 (one reviewer); P12-06 and P12-07 risk 2; P12-04 risk 2 (money minor units, parity fixture); P12-02 steps as in design section 8.

## 7. Open items (UNVERIFIED)

1. The exact 3rd argument and `RootExclusion` field names at BC 0.44.1: read `service-profile.ts` before H0.
2. Whether any mounted root imports `status`, `help`, `policy` or `reference-catalogue` today (BC will throw and name it; the answer decides whether a decoupling PR precedes 1a or 1b).
3. P12-04: whether the `policy` exclusion lands in P12-04 or after its readers move (this note assumes the same PR, flag OFF).
4. P12-02-4a acceptance and BC release version for 2b.
