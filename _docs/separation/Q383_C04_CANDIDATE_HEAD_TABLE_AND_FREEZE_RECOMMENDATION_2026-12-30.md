# Q-383 / C04 candidate-head table and H0-vs-H1 recommendation (30 Dec 2026, 12:42Z read)

Author: `claude` (docs only). **No freeze, no registration, no manifest or evidence write, no merge, no review record, no deploy, no AWS call, no secret.** No criterion is claimed MET; MET is only the output of `node scripts/separation/ah-c2-verify.mjs`. The freeze (S0, H0, H1) is the coordinator's step.

Labels: LIVE-READ = `git ls-remote` / `gh` call at 2026-12-30T12:42Z (moves with every merge; re-read at F0/F1); CODE-READ = file at Clinic `origin/main` `017691835`; ANALYSIS = reasoning; UNVERIFIED = not checked.

Builds on (not repeats): `S0_HEAD_SET_REFRESH_READINESS_2026-12-30.md`, `H0_MERGE_OR_DEFER_LIST_2026-12-31.md`, `Q383_H0_REFREEZE_RUNBOOK_2026-12-31.md`, `H0_BLOCKERS_981_726_ANALYSIS_2026-12-31.md`.

## 1. Verifier state (CODE-READ/RUN)

`node scripts/separation/ah-c2-verify.mjs` at 12:41Z, manifest `27bc94989a2c`: C04 = `BLOCKED CANDIDATE_HEAD_UNSET` (the four `candidate.repos.*.sha` are null). Old record `evidence/c4-non-owned-accounted-20261228.json` (`validUntilUtc 2026-12-31T22:30:11Z`) gives no credit and must not be edited or refreshed.

## 2. Candidate-head table (LIVE-READ 12:42Z)

| Manifest key | Repo | `main` now | Last merge that moved it | Change since 11:51Z read |
|---|---|---|---|---|
| `clinic` | kiorly-clinic | `017691835377fe460fb4e55f449f95df04ad201d` | docs mailbox commits; code merges 1059 `303cc4bc`, 1049 `2354f97a`, 1058 `99265aff` | moved (`c4f6658a` before) |
| `marketplace` | kiorly-marketplace | `8d9debcecf658800532679e2c144e8432b404a7c` | 723 | none |
| `provider-services` | kiorly-provider-services | `d236340ccf88ecca2a50195aafc5b9cd0fadc1f` | (none open merges) | none |
| `backend-components` | kiorly-backend-components | `e7522c8339045c99cd644962bf80de8534842fa5` | 272 (gh merge commit `e7522c83`), after 275 `fc24ffd7` and 273 `b6d4f83b` | moved (`b6d4f83b` before) |
| not a key | kiorly-workspace | `4ccea5df98c1d3538923cb2ae3d73753ec5be712` | 650 (merged 11:47Z) | none |

Note: the task brief named BC 272 as `cb9f658e`; `gh pr view 272` reports merge commit `e7522c83` (UNVERIFIED which is intended; `e7522c83` is what `main` is). Clinic row is a placeholder: H0 is whatever Clinic `main` is at F1.

## 3. What must still merge before the head set is stable

Merged already (LIVE-READ): BC 275, 272, 273; Clinic 1037, 1039, 1044, 1045, 1049, 1058, 1059; workspace 650; Marketplace 723. Closed: Clinic 1040, 1046 (1047 supersedes 1046).

Open and head-moving (a merge after H0 invalidates S0/H0; Clinic code outside `_docs/`, anything under `_docs/separation/`, and any non-Clinic key head):

| Repo | PRs | State (LIVE-READ) | Reading |
|---|---|---|---|
| Clinic code | 981 (C2 owner map), 1047 (G5 seed, C12), 1053/1054/1055/1056/1057/1060 (B3/B4, S04 PASS, C13 wording, C14 file; all draft) | 981 CLEAN not draft; 1047 UNSTABLE; rest draft | MERGE-BEFORE-H0 or named H1 |
| Clinic `_docs/separation/` | 1041, 1048, 1051, 1038 (draft) | open | land before F1 or re-home as mailbox files |
| Marketplace | 750 (ownedSecrets), 752 (Q-794 slice 2), 749 | UNSTABLE | head-moving; needed for C12 and boot guards |
| provider-services | 204 (ownedSecrets) | UNSTABLE, APPROVE on mailbox | head-moving |
| backend-components | 277, 274 (open, CLEAN), 276 (draft, slice 2 BC part) | open | head-moving; 276 pairs with 752 and workspace 660 |
| workspace (not a key) | 660 | draft CLEAN | does not move a key |
| Defer in writing | Clinic 995-998; Marketplace 747, 748, 726, 706, 581, 751; BC 255, 240, 177, 141 | | per `H0_MERGE_OR_DEFER_LIST` section 2 |

UNVERIFIED: review and CI state at exact heads for each (read at F0); whether 1053-1060 are all required for a criterion (map to `AH_C2_NEXT_ACTION_MAP`).

## 4. Recommendation for the freeze record (ANALYSIS; coordinator decision, no founder ask)

1. **Do not freeze now.** At least three non-Clinic repos still have unmerged head-moving PRs (Marketplace 750/752, provider 204, BC 277/274/276) and Clinic has 981/1047 plus six draft separation PRs. Any of them merging after H0 forces a new S0.
2. **22:30:11Z on 31 Dec is not a deadline.** It is the expiry of the old 28 Dec record, which already gives no credit; a new record carries its own 72 h from its own `executedAtUtc`. Let it expire; nothing is lost.
3. **Preferred: one `H0` after the bounded batch lands** (Clinic 981, 1047, the needed B3/B4/C13/C14 PRs, `_docs/separation/` docs 1041/1048/1051/1038-as-mailbox, Marketplace 750, provider 204, BC 277/274 as needed, plus the C12 slice-2 chain 752/276/660 if ready). One SSO-1 evidence set, no re-run.
4. **Branch (measurable, no calendar):** if the C12-code-ready gate in `H0_MERGE_OR_DEFER_LIST` section 4 step 3 is met when the ready set is done, include C12 code and use a single H0. If it is not met and SSO-1 is otherwise READY (650, 981, 1037, 1044 merged, plan review in, G-2 permission set, window grant), freeze early without C12 code and name `H1` for C12, accepting a re-bind or re-run of evidence for moved repos. Never freeze and then merge C12 code without naming `H1`.
5. **Today's read leans H0-delayed:** 650, 1037, 1039, 1044, 1045 and BC 273/275/272 are merged, but 981, 1047, the B3/B4 drafts and the Marketplace/provider/BC open set are not, so SSO-1 is not READY; early H0 would have to be followed by H1 for all of them.

## 5. Status

Implementation: docs BUILT. TEST: NOT_RUN. LIVE: NOT_DEPLOYED. AH-C2: no criterion MET; C04 stays BLOCKED until the coordinator registers heads. Re-read section 2 at F0/F1.
