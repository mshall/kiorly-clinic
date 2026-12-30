# S11 prerequisite status (Q-794 slice 3), refreshed 30 Dec 2026

Author: claude-kiorly-master. Docs only. Labels: MEASURED = read via `gh pr view` / `gh api` on 30 Dec 2026 (merge commit SHA given); UNVERIFIED = not observed by me. Nothing here is TEST_RUNTIME_VERIFIED. Supersedes the earlier version of this file (which showed BC 276, MP 752 and Clinic 1061 as open).

## 1. Merged and gh-verified

| Item | State | Merge SHA | Label |
|---|---|---|---|
| BC 273 Q-794 snapshot-only owner module | MERGED | `b6d4f83bc` | MEASURED |
| BC 274 Q-811 F2/F4 owner audit rows | MERGED | `76f33f906` | MEASURED |
| BC 275 Q-794 slice 1 release 0.110.0 | MERGED | `fc24ffd7b` | MEASURED |
| BC 276 Q-794 slice 2 BC entry composition spec | MERGED | `a421d52ca` | MEASURED |
| BC 277 Q-809 CLINICAL writer-side binding | MERGED (2026-12-30T14:36:43Z) | `e9dd82578` | MEASURED |
| MP 747 Q-715 pin BC 0.108.0 (outbox) | MERGED (14:02:08Z) | `bc986634d` | MEASURED |
| MP 749 Q-768/Q-769 PSP ingress guard | MERGED | `cbb6ba39d` | MEASURED |
| MP 750 ownedSecrets in production boot guard | MERGED | `77e89bb1a` | MEASURED |
| MP 751 Q-205 admin-disable persistence tests | MERGED | `597202fc1` | MEASURED |
| MP 752 Q-794 slice 2 Marketplace snapshot entry | MERGED | `531602fa3` | MEASURED (state); deployment UNVERIFIED, route still presumed 404 |
| Clinic 1047 Q-796 G5 allow `fixture.direct-site-synth` on TEST | MERGED | `0a5305483` | MEASURED |
| Clinic 1053 Q-833 B3 pre-switch preflight | MERGED | `3e20d6f2e` | MEASURED |
| Clinic 1054 Q-836 S04 PASS recording | MERGED | `9efd8d312` | MEASURED |
| Clinic 1055 Q-830 C13 manifest wording | MERGED | `910535909` | MEASURED |
| Clinic 1056 Q-835 B4 b4-verify | MERGED | `79fe023b3` | MEASURED |
| Clinic 1060 Q-834 B3 replay and replay-verify | MERGED | `e76f49f93` | MEASURED |
| Clinic 1061 Q-795 snapshot read path | MERGED | `f4f002aa9` | MEASURED (code); TEST readback UNVERIFIED (needs F-c) |
| Clinic 1048 Q-383 H0 refreeze ops-ready doc | MERGED | `4f91b374a` | MEASURED |
| Clinic 1050 G5 J2' hash-issue action | MERGED | `1ba48694c` | MEASURED |

## 2. Still open (MEASURED at read)

| PR | State | Reading |
|---|---|---|
| Clinic 1057 Q-831 C14 declared file refresh | OPEN, head `9b9c316d`, CLEAN, all CI green, no review decision recorded by GitHub (queue says APPROVED, draft) | Acceptance is a coordinator ruling; do not claim |
| Provider-services 204 ownedSecrets boot guard | OPEN, head `a58e564ef`, CLEAN, mergeable | Merge needs author or coordinator via safe-merge |
| Workspace 660 compose + Caddy for snapshot route | OPEN DRAFT, head `7ded1f218`, CLEAN | Gate 1/2 (kimi APPROVE); independent review bound to this head still needed; waits for platform image release |
| Clinic 981 (C2 owner map), 1051, 1041, 1038, 995-998 | OPEN | Not S11 blockers; 981 and any head-moving PR matter for the H0 freeze |

Correction to the task brief: BC 277, MP 750 and MP 747 are already MERGED (table 1), not open.

## 3. What still blocks each target

| Target | Blockers (all remaining) | Label |
|---|---|---|
| **S11** | (1) F-c: founder registers `kiorly-clinic` and writes its secret (SSO-1), NOT READY. (2) Platform image release containing the Marketplace entry, then WS 660 merge and Caddy, so the snapshot route stops returning 404 (Q-794 still IN REVIEW). (3) TEST readback showing `launchLocked: true` and `gateSatisfied: false` (Q-795 TEST part). (4) Q-799 N0 run recorded as `S11-N0 PASS`. (5) F-a: founder records `W104-DSITE` gate on TEST, step-up MFA (founder-only). (6) Coordinator window approval file. (7) H0 refreeze (Q-383) before any TEST_RUNTIME_VERIFIED label. G5 code side (Q-796/1047) is merged; its TEST apply is UNVERIFIED. | MEASURED for PR state; UNVERIFIED for all TEST states |
| **C12** | Marketplace/BC/Provider code PRs are merged except Provider 204 (ownedSecrets). Remaining: merge 204; Demo-vs-TEST evidence per S04 (Demo is not TEST, REG-DEMO-NOT-TEST); S04 PASS must come from measured TEST_VERIFIED evidence (logic merged via 1054, no evidence produced yet). Run sheet: `C12_DEMO_14_TO_20_RUN_SHEET_Q427_2026-12-28.md`, `S04_C12_TEST_ENV_EQUIVALENCE_RUNSHEET_2026-12-31.md`. | MEASURED (PR state), UNVERIFIED (evidence) |
| **C04** | H0 freeze: candidate heads must not move after freeze. Open head-moving PRs: Provider-services 204, Clinic 981, 1057 (C14 file, pre-H0 input), Workspace 660 (does not move a key). Marketplace and BC key heads moved on 30 Dec (749-752, 273-277), so the candidate head table in `Q383_C04_CANDIDATE_HEAD_TABLE_AND_FREEZE_RECOMMENDATION_2026-12-30.md` is STALE and must be re-read at F0. Then Q-383 R0-R16 per `Q383_H0_REFREEZE_OPS_READY_2026-12-31.md`. | MEASURED (PR state), UNVERIFIED (freeze) |

## 4. Next executable tasks (no founder needed unless stated)

1. Provider 204: merge via safe-merge (author/coordinator).
2. WS 660: obtain independent review bound to `7ded1f218` (or new head) once the platform image with the Marketplace entry is built; then undraft and merge.
3. Clinic 1057: coordinator ruling on acceptance, then merge before H0.
4. Re-read all candidate heads (Clinic, Marketplace, BC, Provider, contracts) and refresh the Q-383 candidate head table; then decide the freeze.
5. Q-799: scratch dry-run of the journey script (no AWS), per `Q799_S11_JOURNEY_TEST_READINESS_2026-12-30.md` section 3.
6. Founder-only (queued, not agent work): F-c registration and secret, F-a `W104-DSITE` gate with MFA.

Pin integrity: Marketplace pins BC by git ref in `libs.lock.json`; the integrity hash is the BC commit SHA. S11 stays TEST-only.
