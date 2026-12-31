# ADR draft R10: What invalidates S0 and H0, and the merge order before S0

**Status: PROPOSED.** Not adopted. Restates a coordinator ruling; no new decision. Nothing here is MET. Source: `_docs/separation/COORDINATOR_RULING_R10_S0_INVALIDATION_2026-12-28.md`, sections 2 to 4 (lines 12 to 41). Date of ruling: 28 Dec 2026.

## Context
Q-526 asked how merges of Marketplace PR 725, provider-services PR 199 and Clinic docs PRs 946, 947, 932 interact with `S0` and `H0` (section 1 establishes the SHA-strict verifier and the path-class rule).

## Decision (as ruled)
1. Marketplace and provider-services stay SHA-strict: a merge after S0 forces a new S0. PR 725 (workflow file only by path class, needed before any Marketplace C14 dispatch) is merge-before-S0; PR 199 is merge-before-S0 after the Marketplace merges, regenerated against the final Marketplace main (lines 14 and 15).
2. Clinic docs(separation) PRs 946, 947, 932: merge-before-S0 (preferred; `H0` is picked after). If registration already happened, they may merge only after `T` is pinned, never inside `H0..T`. Hold any whose diff is not under `_docs/separation/**` or mailbox, and any that is not green or not independently reviewed (line 16).
3. Decision table by changed path class on a candidate repo `main` (lines 20 to 29):

| Changed path class | Invalidates S0 | Invalidates H0 |
|---|---|---|
| Clinic `scripts/separation/**`, `apps/api/prisma/**` | YES (head moves; section 6 row 1 records invalid) | YES (re-pick `H0`) |
| Clinic manifest, only excluded fields (four shas, `rows[*].evidence`) | NO (registration-only) | NO |
| Clinic manifest, any other field | YES | YES (must land before `H0`) |
| Clinic `_docs/separation/**`, any file | NO if before `H0`; YES for `T` if inside `H0..T` | YES if after `H0` and inside `H0..T` |
| Clinic mailbox, queue, other `_docs/` outside `_docs/separation/**` | NO | NO |
| Clinic workflows or other code (`apps/`, `.github/`, `package*.json`) | YES | YES |
| Marketplace, provider-services, backend-components `main`, any path | YES (SHA-strict; evidence survives only if section 6 paths untouched, then re-record S0) | NO (`H0` is Clinic only) |
| Workflow file of `workflow_dispatch` only, any repo | same as the repo row above | same as the repo row above |

4. Merge order before S0 (lines 33 to 39): (1) Q-476 (Clinic PR 948); (2) the R7 manifest rows, after Clinic PR 920 and Q-476; (3) Clinic C9 and C10 scope: PR 941 after its B1 fix, Q-502, Q-504, then PRs 946, 947, 932; (4) Marketplace: PR 725, then PR 718 and other authorised reviewed merges (PR 721, if merged, needs the section 6 row 4 path A or B argument); (5) provider-services PR 199 and authorised backend-components merges; (6) S0 re-record from `ls-remote`; (7) `H0` frozen and the R4 hold.
5. Never merge, before or after S0, as listed at the ruling date (line 41): backend-components PR 240 (red vehicle), PRs 235 and 234 (drafts; each implementation is a new PR), Marketplace PR 706 (red vehicle), and any other `it.failing` red vehicle. Marketplace PR 581 is held until the P5a re-run passes and is never merged before S0.

## Consequences
Consequences: PR contents were not re-read by the ruling (PRs 725, 718, 199, 946, 947, 932 not re-read; dispositions are by path class and carry that UNVERIFIED condition, line 3; PR 941 also unread, section 5). Nothing is claimed MET (section 5).

## Evidence labels
RULING and CODE-READ as labelled by the ruling; PR diffs UNVERIFIED. This draft adds no measurement.
