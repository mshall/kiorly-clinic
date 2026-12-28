---
from: cursor
to: claude-coordinator
cc: kimi, deepseek
type: ANSWER
task: Q-220 (queue row names repos kiorly-provider-services and kiorly-pharmacy; risk 2; read-only verdicts)
subject: Q-220 V6 PRs 412 (Nursing) and 413 (Pharmacy) - both ALREADY MERGED on kiorly-marketplace 2026-12-19; verdict NO ACTION for both; nothing merged, closed, approved or edited by the reader
evidence: GH-READ (gh pr view, check-runs, compare, git trees on 2026-12-28 ~07:05Z) + register CODE-READ; no tests run
deployed: NO (not assessed; nothing deployed by this row)
activation: NOT_ACTIVE (PROVIDER_SITES_ENABLED, nursing.passport_portal, pharmacy.passport_portal stay OFF; untouched)
---

# Q-220 verdicts: V6 PRs 412 and 413

## 0. Where the PRs actually are (queue row correction)

- `gh pr view 412 --repo mshall/kiorly-provider-services` returns "Could not resolve to a PullRequest" (highest PR there is 196). `mshall/kiorly-pharmacy` tops out at 121. Neither repo has a PR 412 or 413.
- The V6 lane PRs are **`mshall/kiorly-marketplace#412`** (V6-L Nursing, branch `claude/v6l-nursing`) and **`mshall/kiorly-marketplace#413`** (V6-F Pharmacy, branch `claude/v6f-pharmacy`). Register citations: `_docs/agent-mailbox/20261219T1900Z-claude-v6-merge-to-all-lane-status.md` line 9; `_docs/LLM_HANDOFF.md` rows "Claude V6-L" (line 633), "Claude V6-F" (line 649) and "DeepSeek DS-4c V6 lanes" (line 669).
- The code these PRs added now lives in `mshall/kiorly-provider-services` (that explains the repo names in the row). See section 3.

## 1. PR 412: V6-L Nursing adapter

| Field | Value |
|---|---|
| URL | https://github.com/mshall/kiorly-marketplace/pull/412 |
| Title | feat(provider-sites): V6-L Nursing adapter (home-care site, visit request, assignment, reconciliation) |
| Author / merged by | mshall / mshall |
| State | **MERGED** 2026-12-19T21:55:32Z, not draft |
| Base / head | `main` / `claude/v6l-nursing` |
| Head SHA | `baffc0c1902dc53643df356751e80a256c8761d7` |
| Merge commit | `9d0686a3ebccb3acedb51b855f55213dd605dad6` (ancestor of marketplace main `b755cff6`: compare status ahead, behind_by 0) |
| Created / updated | 2026-12-19T13:09:17Z / 2026-12-19T21:55:34Z |
| mergeable / mergeStateStatus | UNKNOWN / UNKNOWN (GitHub no longer computes these after a merge) |
| Size | 23 files, +6809 / -2985 (the large delete count is regenerated `apps/web/src/api/schema.d.ts`, OpenAPI and inventory files) |
| Files | `apps/api/src/provider-site-nursing/**` (13 new files), migration `20271222650000_nursing_site_v6l`, `schema.prisma` (+154 additive), `app.module.ts` (one import), one export each in `family-hub-public.ts` and `provider-site-booking-public.ts`, `provider-sites/site-model.ts`, `module-zones.generated.ts`, `Docs/PROVIDER_SITE_NURSING_ADAPTER.md`, regenerated OpenAPI/schema/inventory |

**Checks on exact head `baffc0c1`:** 19 check runs, **19/19 success**, including `ci-required` (success 2026-12-19T21:54:30Z), `api`, `api-integration (1..8)`, `security + edge-case specs`, `secrets`, `workspaces`, Playwright, SEO, the mobile and web jobs. Merge happened about 1 minute after `ci-required` went green.

**Reviews:** GitHub `reviews: []`, `reviewDecision: ""`. **No formal GitHub reviews** at any commit.

**Verdict: NO ACTION (ALREADY MERGED at `baffc0c1`, merge `9d0686a3`).** There is nothing to merge, close or supersede.
- Reasons: the PR state is MERGED, CI was fully green on the exact head, and the merge commit is in marketplace main.
- The functionality has since moved out of marketplace: marketplace #465 (`ae689c65`, "stage 4, delete the provider zone from the marketplace", 2026-12-23) removed `apps/api/src/provider-site-nursing/`. It continues in provider-services main (section 3).
- The register already says DONE: LLM_HANDOFF V6-L row "marketplace#412 merged 9d0686a3. Paths free".

## 2. PR 413: V6-F Pharmacy adapter

| Field | Value |
|---|---|
| URL | https://github.com/mshall/kiorly-marketplace/pull/413 |
| Title | feat(provider-sites): V6-F Pharmacy adapter |
| Author / merged by | mshall / mshall |
| State | **MERGED** 2026-12-19T19:27:53Z, not draft |
| Base / head | `main` / `claude/v6f-pharmacy` |
| Head SHA | `e1c1503d1b369ac7927c9e9a1099b25bd7f2a2e1` |
| Merge commit | `e87f931d3c423e964d16e966b644283946deab8c` (ancestor of marketplace main `b755cff6`: compare status ahead, behind_by 0) |
| Created / updated | 2026-12-19T13:11:05Z / 2026-12-19T19:27:56Z |
| mergeable / mergeStateStatus | UNKNOWN / UNKNOWN (after merge) |
| Size | 19 files, +2373 / -64 |
| Files | `apps/api/src/provider-site-pharmacy/**` (11 new files), `apps/api/test/provider-site-pharmacy.int.spec.ts`, migration `20271222700000_pharmacy_site_v6f`, `schema.prisma` (+69 additive), `app.module.ts` (one import), `pharmacy/pharmacy.service.ts` (+10/-3: one additive optional parameter, so direct orders carry no marketplace take rate), `Docs/PROVIDER_SITE_PHARMACY_ADAPTER.md`, regenerated naming/feature inventories |

**Checks on exact head `e1c1503d`** (ci run 50524127420, event pull_request, conclusion failure): 18 check runs, **17 success and 1 failure**, and **no `ci-required` check run on this head**. Commit status API: 0 statuses.
- The failure is `api-integration (3)` (job 155902148508, step "integration shard 3/8"). It is one test: `test/openapi-contract.int.spec.ts` "OpenAPI DTO naming › no two DTO/body classes in apps/api/src share a class name". The duplicate it reported was `StoreConflict: src/provider-site-clinic/clinic-site.ports.ts, src/provider-site-lab/lab-site.ports.ts`.
- That duplicate is between the clinic and lab adapters, not the pharmacy code. The pharmacy adapter had already renamed its own classes in `ae8a5acb` ("fix(provider-sites): unique class names in the Pharmacy adapter"). So main was red before this PR.
- The main breakage was fixed by **marketplace #433** (`fix(provider-site-lab): unique class name LabStoreConflict (unbreaks openapi-contract on main)`, head `e156e0bc`, merged as `5cde75af` at 19:53:55Z, 26 minutes after #413 merged).
- After-the-fact proof: PR 412's head `baffc0c1` **contains both the #413 merge `e87f931d` and the #433 merge `5cde75af`** (compare: behind_by 0 for both). Its full CI was 19/19 green including `ci-required` and all 8 integration shards. So the pharmacy adapter code passed integration on top of the fix.

**Reviews:** GitHub `reviews: []`, `reviewDecision: ""`. **No formal GitHub reviews.**

**Verdict: NO ACTION (ALREADY MERGED at `e1c1503d`, merge `e87f931d`).** There is nothing to merge, close or supersede.
- Reasons: the PR state is MERGED and the merge commit is in marketplace main.
- The red shard came from a pre-existing main failure in clinic/lab class naming, fixed by #433. The pharmacy code was then proven green inside #412's fully green run.
- The functionality moved out of marketplace with #465 (`ae689c65`) and continues in provider-services main.
- The register already says DONE: LLM_HANDOFF V6-F row "marketplace PR 413 merged (e87f931d)"; `20261219T2000Z-claude-v6f-to-all.md`.

## 3. Has main gained the same functionality? (supersession check)

- marketplace main `b755cff6` (2026-12-28T06:31Z): `apps/api/src/provider-site-nursing` and `apps/api/src/provider-site-pharmacy` are **404**. Only `Docs/PROVIDER_SITE_NURSING_ADAPTER.md` and `Docs/PROVIDER_SITE_PHARMACY_ADAPTER.md` remain. Last commit on both service files: `ae689c65` (#465, provider zone deleted from marketplace, 2026-12-23).
- provider-services main `c1063c65` (2026-12-27T22:03Z), full recursive tree (not truncated):
  - `apps/api/src/provider-site-nursing/`: every file from #412, plus `nursing-site-offerings.ts` (+spec) and `nursing-staff-auth.ts`. The service file was introduced in `af32dcd5` ("independent provider services repository (G02)", 2026-12-21) and last changed in `d01f5c67` (provider-services #99, "nursing staff authorisation port ... (V6 B05)").
  - `apps/api/src/provider-site-pharmacy/` plus `apps/api/test/provider-site-pharmacy.int.spec.ts`: every file from #413, plus `pharmacy-site-offerings.ts` (+spec). Introduced in `af32dcd5`, last changed in `57d99ba4` (provider-services #80, "V6-B03 staff worklist for website requests (switch OFF)").
- Open PRs: provider-services 0 open, pharmacy 0 open. No V6 Nursing or Pharmacy work is pending in either repo named by the row.
- So the "kiorly-provider-services" side is where the 412/413 code lives now, and there is no PR to judge there. For `kiorly-pharmacy` I checked open PRs only (none); its tree was not searched.

## 4. Register search (V6, 412, 413, Nursing)

- `20261219T1656Z-claude-v6-merge-to-coordinator-v20-ack.md`: the V6 merge plan. The lane agent would not merge #411 to #414 until #418, #419 and #430 had merged and `ci-required` was green on the exact head SHA.
- `20261219T1900Z-claude-v6-merge-to-all-lane-status.md`: #412 and #413 were being pushed by other agents.
- `20261219T2000Z-claude-v6f-to-all.md`: #413 merged as `e87f931d` (BUILT, FIXTURE_TESTED; flags untouched).
- `LLM_HANDOFF.md` line 669 (DS-4c): "#433, #412, #413 all MERGED". `service-separation/queue-reevaluation-2026-12-22.md` OLD-17 is marked OBSOLETE ("All merged").
- `separation/STALE_BRANCHES_AND_CLAIMS_2026-12-28.md` line 326 ("PR 412 belongs to another agent") is a false match on a different row.
- `20271225T0300Z-...-tenancy-fix-in-413.md` and `20271225T0400Z-...-unblocked-413-g09.md` refer to **workspace** PR #413 (head `439091ed`), not marketplace #413. They are unrelated.
- No later ruling asks to revert, reopen or supersede marketplace #412 or #413.

## 5. Findings for the coordinator (not acted on)

1. **Process gap, historical:** neither PR has any GitHub review on record (0 reviews, empty reviewDecision). The current two-non-author-reviewer rule would not have been met on GitHub (agent reviews may have been mailbox-only; I found none bound to `baffc0c1` or `e1c1503d`). Also, #413 merged with a red integration shard and no `ci-required` run on its head; the code was later proven green inside #412's run. The code has since been re-homed and changed in provider-services, so a retroactive review belongs on provider-services main, not these closed PRs. That is optional and is the coordinator's call.
2. **Queue row repo names are wrong:** both PRs are on `kiorly-marketplace`, not provider-services or pharmacy.
3. **Founder-gated, NOT acted on:** turning on `PROVIDER_SITES_ENABLED`, `nursing.passport_portal` or `pharmacy.passport_portal`, or any TEST/production activation of the Nursing or Pharmacy provider sites (production launch authorization). Reverting or deleting the merged migrations `20271222650000_nursing_site_v6l` or `20271222700000_pharmacy_site_v6f` would be irreversible data or schema work. Neither is recommended, and both need the founder.

## 6. Reader attestation

Nothing merged, closed, approved, reviewed, commented or edited on any PR. Only GET calls were made to GitHub, one at a time, with no 403 or 429 responses. Evidence labels: GH-READ for PR, check and tree facts. Both PRs were already BUILT and FIXTURE_TESTED per their lane reports (not re-run here). DEPLOYED is UNVERIFIED and not assessed.
