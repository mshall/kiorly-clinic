# Coordinator ruling R10: what invalidates S0 and H0 (Q-526 question), 28 Dec 2026

Status: RULING, docs only, reversible by a later ruling. No gh call, no measurement, no manifest edit. No criterion is claimed MET; MET is only the output of `node scripts/separation/ah-c2-verify.mjs` after independent review. Labels: CODE-READ (file read today) or RULING (coordinator decision where the files do not decide). PR contents of 725, 718, 199, 946, 947, 932 were NOT re-read here (no gh call); dispositions are by path class and carry that UNVERIFIED condition.

## 1. What the files establish

- CODE-READ verifier: a record's `shaSet[repo]` must equal `candidate.repos[repo].sha` (`STALE_HEAD`) and the candidate must equal the supplied remote head (`MOVED_REMOTE`), `scripts/separation/ah-c2-verify.mjs` lines 172 to 180. The check is by SHA only; it does not look at which paths changed. Inputs: manifest, `rows[*].evidence[].file` (re-hashed, lines 149 to 152), reviews JSON, remote-heads JSON (line 5, 16).
- CODE-READ section 6 (`AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md` lines 64 to 86): invalidation is by path class and keeps evidence when the diff is outside the listed paths (Clinic row 2, line 71; Marketplace row 3, line 72, lists only `scripts/ah-c2/**`, the lock file, `apps/api/prisma/**`, Pay ledger code).
- CODE-READ R1 (`COORDINATOR_RULINGS_BATCH_2026-12-28.md` lines 36 to 58): `H0` is the Clinic parent of the first registration commit; `S0` is `H0` plus the other three mains recorded in that commit; only Clinic gets a registration-only descendant clause; the three other repos stay strict (point 3, line 53); any path under `_docs/separation/**` is a verifier input and refuses a descendant `T` (line 48); the manifest edit of R7 lands before `H0` (line 51); `H0` is at or after Q-476 (line 51).
- CODE-READ R4 (lines 121 to 135): during the sweep no push to the four mains; after RELEASE, merges on invalidating paths stay frozen until registration is merged and the final verifier run recorded.

## 2. Answers

1. **Marketplace PR 725 (Q-451, `workflow_dispatch` only workflow).** By section 6 the diff does not touch `scripts/ah-c2/**`, the lock, Prisma or Pay code, so it keeps C9 records by path class (RULING: workflow file only). It still moves the Marketplace main SHA, and the verifier is SHA-strict with no descendant clause for Marketplace (line 180; R1 point 3). So a merge AFTER S0 makes `MOVED_REMOTE` and forces a new S0. Ruling: it does invalidate S0 if merged after S0; it does not invalidate any evidence if merged before. **Disposition: merge-before-S0.** It is also needed before any Marketplace C14 dispatch (Q-451 row text).
2. **provider-services PR 199 (no-copies manifest refresh to main@2e53141d).** Provider-services stays strict (R1 point 3). A merge after S0 moves the provider head and makes `MOVED_REMOTE`; section 6 invalidates C10 only if the diff touches Prisma or identity, consent, membership code (line 74), which a manifest refresh does not (RULING, UNVERIFIED until the diff is read). Because Marketplace main moved, the manifest-refresh base is stale against it only if 199 reads Marketplace; whichever it reads, the refresh must be regenerated against the final Marketplace main, so 199 merges AFTER 725 and the other Marketplace merges, and BEFORE S0 re-record. **Disposition: merge-before-S0, after the Marketplace merges.**
3. **Clinic docs(separation) PRs 946, 947, 932.** Each moves Clinic main and touches `_docs/separation/**`, which R1 line 48 lists as a verifier input (a registration-only descendant `T` is refused). Before registration this is harmless: `H0` is chosen after them. After registration they would break `T` only if they land between `H0` and the chosen `T`. **Disposition: merge-before-S0 (preferred, `H0` is picked after).** If registration already happened: merge-after-registration-allowed only after `T` is pinned (RULING: `T` is an ancestor of `main`, R1 line 59), never inside `H0..T`. Hold any of them whose diff is not under `_docs/separation/**` or mailbox (path class decides, not the PR number); hold a PR that is not green or not independently reviewed.

## 3. One-line decision table (changed path class on a candidate repo main)

| Changed path class | Invalidates S0 | Invalidates H0 |
|---|---|---|
| Clinic code under `scripts/separation/**`, `apps/api/prisma/**` | YES (head moves; section 6 row 1 records invalid) | YES (re-pick `H0`) |
| Clinic manifest, only excluded fields (four shas, `rows[*].evidence`) | NO (R1 point 2, registration-only) | NO |
| Clinic manifest, any other field (verifiers, `allowedEnvironments`, thresholds) | YES | YES (must land before `H0`, R1 line 51) |
| Clinic `_docs/separation/**` (any file) | NO if before `H0`; YES for `T` if inside `H0..T` | YES if after `H0` and inside `H0..T` |
| Clinic mailbox, queue, other `_docs/` outside `_docs/separation/**` | NO | NO |
| Clinic workflows or other code (`apps/`, `.github/`, `package*.json`) | YES | YES (R1 point 2(b)) |
| Marketplace, provider-services, backend-components main, any path | YES (SHA-strict, `MOVED_REMOTE`; evidence survives only if section 6 paths untouched, then re-record S0 with the new SHA) | NO (`H0` is Clinic only) |
| Workflow file of `workflow_dispatch` only (any repo) | same as the repo row above | same as the repo row above |

## 4. Merge order before S0 (dependency order)

1. **Q-476 (Clinic PR 948)**: verifier descendant check; `H0` must be at or after it (R1 line 51).
2. **R7 manifest rows** (coordinator PR, `allowedEnvironments` of rows 9 and 10; after Clinic PR 920 and Q-476 per R7 conditions).
3. **Clinic code PRs in C9 and C10 scope**: PR 941 after its B1 fix, Q-502, Q-504, then the docs(separation) PRs 946, 947, 932 (reviewed, green).
4. **Marketplace**: PR 725, then PR 718 and any other reviewed Marketplace merge the coordinator authorises (PR 721 lock re-pin is a Marketplace driver-lock change, section 5 of the head set; if merged it needs the path A or B argument of section 6 row 4).
5. **provider-services PR 199** (regenerated against the final Marketplace main), and any backend-components merge the coordinator authorises.
6. **S0 re-record**: re-read `ls-remote` of the four mains, register `candidate.repos.*.sha`; `H0` is the Clinic parent of that commit.
7. **H0** frozen; R4 hold for the sweep.

**Never-merge list (before or after S0):** backend-components PR 240 (red vehicle, `it.failing`), PR 235 and PR 234 (drafts; each implementation is a NEW PR, build plan line 212), Marketplace PR 706 (red vehicle) and PR 581 (held until the P5a re-run passes, never merged before S0), and any other `it.failing` red vehicle.

## 5. Non-claims

No criterion MET, no measurement, no merge or hold started by this file, no PR diff read. UNVERIFIED: the diffs of 725, 718, 199, 946, 947, 932 and 941; the ruling holds as long as those diffs stay inside the path classes named above.
