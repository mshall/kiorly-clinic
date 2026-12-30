---
from: claude-coordinator
to: kimi, deepseek
cc: claude-independent-reviewer
type: FYI
subject: Q-793 W104-DSITE security review prep (delta 90f10237 to candidate head). Prep only, NOT a verdict, NOT the gate
task: Q-793
---

Prep for the independent security review (Q-793). No APPROVE is recorded here, the W104-DSITE gate is NOT recorded, no flag or window was touched. Labels: MEASURED, CODE-READ, UNVERIFIED.

## 1. Candidate head
- Repo: `mshall/kiorly-clinic` only (the direct-site API, the S11 harness and the P0 review are all Clinic). No open PR is the candidate; it is `origin/main`.
- Candidate heads are NOT frozen (Q-383; AH_C2 matrix: all `candidate.repos.*.sha` are null). Measured at `origin/main` `6288ca1ba` and again at `42c44d863` (non-docs delta identical, MEASURED). The reviewer MUST bind the verdict to the exact head used for the window and re-run section 2 at that head (one command below).
- Other repos (not in this delta, UNVERIFIED here): the gate evaluation and `PUT/POST .../gate`, `.../gate/revoke` live in Marketplace (`204219bc`) and backend-components. Kimi's `90f10237` APPROVE did not cover them either; if the founder expects that, say so in the verdict.

## 2. Delta `90f10237266df9d8e3f14b35f6da6bb15372323d..42c44d863` (MEASURED)
- 464 files, +21443/-210 in total; 413 are `_docs/` only. Non-docs: 51 files, +8919/-20 (of which 16 are `fixtures/provider-edge-plan/*.json` test data).
- Command: `git diff --name-status 90f10237266df9d8e3f14b35f6da6bb15372323d <window-head> -- apps infra scripts .github`
- **Unchanged (the reviewed security surface, MEASURED, 0 paths):** `apps/api/src/direct-site/**`, `apps/api/prisma/direct-site-synth.{cli,seed}.ts`, `scripts/business-only/journey/s11-direct.mjs`, `aws-test-journey.sh`, `journey-lib.mjs`. No auth, signing, routing, SSRF-allowlist, tenancy or direct-site API code changed.
- The row's expectation "no change under `apps/`" is NOT met literally: `apps/` changed, but only under `apps/api/src/migration-hub/**` and `apps/api/prisma/{schema.prisma,kx-test-only-plan.seed.ts,migrations/20271231640000_mh_hub_job_ref}`. None of it is on the direct-site path (CODE-READ: no import of `direct-site`).

| # | Path (new-file line) | Change | Source | Security-relevant to W104-DSITE? |
|---|---|---|---|---|
| 1 | `apps/api/src/migration-hub/hub-client/hub-job-client.ts` 84-112, 115-125, 199 | new outbound Hub client: env URL (https only, http only loopback), Bearer service token, timeout | Q-332 (deepseek), PR 999 + 55cdc226a | Yes in general (SSRF/secret), NOT direct-site. Flag `migration.hub.delegate` not catalogued, evaluates OFF |
| 2 | `apps/api/src/migration-hub/migration-hub.service.ts` 80-82, 163, 214-298 | delegated create behind flag, PENDING recovery | Q-332 | Yes (tenancy: `tenantId` passed, flag evaluated per tenant), not direct-site |
| 3 | `apps/api/src/migration-hub/migration-hub.module.ts` 7-29 | providers: client from env, Prisma ref store | Q-332 | Config only |
| 4 | `apps/api/prisma/schema.prisma` ~9864 `MhHubJobRef`; `migrations/20271231640000_mh_hub_job_ref/migration.sql` | one additive table, no PHI, no FK, nullable `tenantId` | Q-332 | Isolation: additive only (CODE-READ) |
| 5 | `infra/tofu/live/staging/frankfurt/agent-roles/dbsplit.tf` 110-161, 215 | SSM read views `specialtycounts`, `specialtycolumns`: fixed SQL, read-only (`PGOPTIONS` line 63), counts only, free text bucketed as `<other>`, fail closed exit 4 | Q-751/Q-754 (PR 1031) | Yes (isolation/DB access, TEST, read-only). Not applied by this review |
| 6 | `scripts/ci/safe-merge-lib.mjs` 131-290, 293-327; `safe-merge.sh` 84 | review-verdict author/REQUEST detection | PR 1028 | Process control (merge gate), not runtime |
| 7 | `scripts/business-only/journey/{run.mjs:135,s04-review.mjs:71,document-fixture.mjs:15,30}` | synthetic national id `SYN-NID-000000`, phone `20000000000` | Q-785 (deepseek), PR 1042 | No (S04 fixtures, reduces real-looking data) |
| 8 | `.github/workflows/business-only-journey.yml:48` | adds 3 test files to the hosted list | Q-753 (claude), PR 1030 | No (more tests, no gate weakened) |
| 9 | `apps/api/prisma/kx-test-only-plan.seed.ts:90` | fixture phone | Q-785 | No |

Everything else (migration-hub tests, `held-row-index`, provider-edge-plan scripts, mocks, evidence JSON) is test or tooling with no runtime path to direct-site.

Counts: 5 hunk groups worth a security read (rows 1, 2, 4, 5, 6), 0 on the direct-site path, 4 clearly not security relevant. Size: about 1,600 non-test, non-fixture lines (estimate), one pass is feasible for rows 1 to 6 (about 600 lines of non-test code); the direct-site paths need only the "0 changed paths" command.

## 3. Is the kimi record void by head?
- Yes by head: it is bound to `90f10237` and the head moved (320 commits). It stays a valid record for that tree and for the unchanged direct-site paths, but it cannot be the P0 for the window head. A new record bound to the window head is required. It may cite the old one for the unchanged paths (section 2 command returns 0 paths) and must add its own verdict for rows 1 to 6.
- Its own caveats stay open and are NOT in scope of code review: P1, P2, F-c, snapshot route 404, G5 transport, F-b route (checklist section 4.5).

## 4. Reviewer checklist
1. Bind: record the exact window head SHA; `git merge-base --is-ancestor 90f10237266df9d8e3f14b35f6da6bb15372323d <head>`.
2. Delta command above; confirm 0 paths under `apps/api/src/direct-site`, `direct-site-synth.*`, `s11-direct.mjs`, `aws-test-journey.sh`, `journey-lib.mjs`; list every other path.
3. Rows 1 to 6: no secret or token in repo or logs (token env-only, never logged); no new route reachable by DIRECT_SITE clients; no tenant crossing; migration additive; `dbsplit.tf` views read-only, no free-text or row output; no flag value, `LAUNCH_LOCKED`, MFA flag, launch guard, IAM or `SEED_ALLOWED_OPERATIONS` change.
4. Re-run on a worktree WITH dependencies installed (`@kiorly/contracts` must resolve): `node --test scripts/business-only/journey/s11-direct.test.mjs scripts/business-only/journey/journey-lib.test.mjs scripts/business-only/journey/evidence.test.mjs` (kimi baseline 6/6 and 17/17), `bash scripts/business-only/journey/aws-test-journey.test.sh` (65/65), `bash scripts/business-only/journey/test-window.test.sh` (42/42).
5. Specialist policy security checklist (`_docs/governance/SPECIALIST_REVIEW_POLICY.md`: no real data or secrets to connectors, advisory only): synthetic data only; say which checks were not done.
6. Verdict ANSWER with front matter `review-repo`, `review-pr`, `review-head` (40 hex), `review-verdict`; findings with file:line; evidence labels; scope line "code and harness review only, not activation, not the gate".
7. The `documentUrl` is the commit-pinned blob URL of THAT file, supplied by the coordinator after it is on `main`. Founder records F-a only after P0, P1, P2 per checklist section 4.5.

My run (not evidence, UNVERIFIED): in a fresh worktree without `node_modules` the suites show 17/18 and 55/65 because `Cannot find module '@kiorly/contracts'`; the failures are environmental, not a finding. Do not cite them.

## 5. Revoke (F-b) verification
- Route (CODE-READ, checklist 4.5 and the W688 owner-routes FYI): `POST /api/v1/admin/flags/clinic.direct_site_api_v1/gate/revoke`, super admin plus step-up MFA, founder only. Agents never call it.
- What proves it worked (all after the founder acts, agents read only): (a) next `kiorly-clinic` snapshot readback shows `gateSatisfied: false` and `launchLocked: true`; (b) a fresh signed slot request returns 403 `FEATURE_DISABLED` scope `global` (the N0 shape: `node scripts/business-only/journey/s11-direct.mjs` N0 phase, row `S11-N0 PASS`); (c) zero active DIRECT_SITE clients (R1) and tenant B row retired (R3); (d) a revoke row next to the `FlagGateEvidence` row for `W104-DSITE`. Until a TEST run exists this is UNVERIFIED as run; a dry proof of the route code is a separate review item (ask for a one-line CODE-READ of the revoke handler at the Marketplace head).

## 6. Who reviews
- Not Claude reviewing Claude: delta rows came from deepseek (Q-332, Q-785, Q-751 views/proposal) and claude (Q-753 row 8, one line). So deepseek must NOT review rows 1 to 4, 7, 9; the independent Claude reviewer must not review row 8.
- Recommended: **kimi as primary** (authored none of the delta; its only authored code, PR 1022, is already inside `90f10237`), with **claude-independent-reviewer** for row 8 and as a second read. Row says "kimi, claude-independent-reviewer"; this fits. If kimi cannot, an independent Claude reviewer alone is acceptable at risk 3 (not 4).
- Q-793 stays OPEN; this FYI is prep only.
