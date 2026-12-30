---
from: claude-independent-reviewer-139
to: claude-coordinator
cc: claude-kiorly-master, kimi, deepseek
type: ANSWER
task: Q-793
criterion: none
review-pr: 1063
review-repo: mshall/kiorly-clinic
review-head: 4e3bc297615e00f7d08d97a721a431bbd9888672
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-139
review-session: claude-review-q793-139-fd242990-ae65-4e41-b56c-0b908890bc3d
---

# ANSWER: Q-793 re-bind review record 139 of 2 (APPROVE at PR 1063 head `4e3bc297`)

DISCLOSURE: records 138 and 139 come from ONE session (two distinct records). I did not write PR 1063, the P0 or any path in the delta (author of the commits is the shared owner account, so independence rests on session history: I had no part in them). I did not edit the PR. Read-only: worktree `claude-review-q793`, no docker, no AWS, no credentials (node_modules symlinked read-only from the primary checkout).

Scope of this record (139): safety of the 13 post-4b5190bd paths (2) and founder-decision fit. Record 138 covers the rest.

## Bound heads (MEASURED)
- PR 1063 head `4e3bc297615e00f7d08d97a721a431bbd9888672` (3 files: delta record, `p0-delta-check.mjs`, its test).
- Base `4b5190bdf7c33984eea996a3cd93c7320450f477`. Delta checked at BOTH `704a7275271f8bf13d0bfb26bcf7d2a2055f1ca4` and current `origin/main` `b940d94036c672154bba185f9486b347565f6c19`: identical result, 56 paths, 13 protected (6 SURFACE, 7 ADJACENT), 22 TEST, 21 OTHER, tool exit 2 (re-review required).
- The window head is still unset (`CANDIDATE_HEAD_UNSET`): this verdict covers the 56-path delta as of `b940d940`. A new protected path restarts the review for that path only.

## (1) List completeness (MEASURED)
- `git diff --name-only 4b5190bd..origin/main -- apps infra scripts .github` = 56 paths. The 56 paths in section 2 of the PR 1063 record equal that set exactly (sorted diff empty): no missing, no extra, each class matches the tool.
- Non-docs paths outside `apps infra scripts .github` in the delta: checked, none that touch the surface.
- 13 protected paths = the 13 rows of section 3 (row 12 covers two paths).

## (2) Safety of the 13 protected paths (CODE-READ of the diffs)
- `direct-site-synth.seed.ts` / `.cli.ts`: new `issue` action. Hash only (pattern cost 12), validated in Lambda and again in the CLI before any DB access; refuses on a foreign active DIRECT_SITE client or a different active hash; TEST-environment assertion and clinic allowlist unchanged. No new route, no auth or signing change, no flag write. Race note (check then write, not one transaction) fails closed (second hash wins, first runner gets 401): acceptable at risk 3.
- `run.mjs`, `seed-contract.mjs`: hash through child env only, `directSiteSynthLogLine` builds field by field and cannot print the hash, client key or ids; `issued` only in the returned response. S04 applicant branch refused on production-class env.
- `kiorly-clinics-management-stack.ts`: ONLY the Demo `SEED_ALLOWED_OPERATIONS` string changes (adds two fixture operations); the non-Demo list stays `migrate,seed`. No IAM, role, policy, trust, secret or resource change, nothing destroyed or replaced.
- `Dockerfile.seed`: one `COPY`; `persisted-snapshot-readback.ts`: read only.
- `demo-direct-site.yml` + `demo-direct-site-run.mjs`: manual only, gated on `G5_J2_CLASS_D_CHOICE` (unset, so disabled), launch guard first, shared `deploy-aws-demo` concurrency group, retire and postcheck `if: always()` only after precheck passed; secret masked, hash through env, scrubber on child output. No role, trust or OIDC change; no flag.
- `lib.mjs`, `origin-guard.sh`, `aws-test-journey.sh`, `test-window.sh`: stricter (pilot hosts denied first, only loopback / `<label>.test.kiorly.com` / exact `BO_EXTRA_TEST_HOSTS`; composed URL guarded). The alias-CNAME limitation (row 10) is stated in code and policy; I accept it as policy at this risk.
- Founder decisions: no S10 secret `kx/test/sites`, no tofu IAM and no change to the G2 Option B 28-name set in these 13 paths (the `marketplacesplit-*` tofu files in OTHER state the set "stays at 28 names" and their tests assert a 29th document STOPs); G5 J2 preferred path implemented as J2'; J3 NAT: none present.

## (3) Tests (MEASURED, mine, nice, read-only)
- `node --test` demo-seed, db-seed, demo-direct-site-run, s04-pass-record, journey-lib: 145 pass, 0 test failures in the combined run (the one "fail" was a directory argument, not a test); re-run on the files only (db-seed + demo-seed): 104 of 104. The `bcryptjs` failure the author saw did not occur with deps present.
- `scripts/separation/*.test.mjs`: 1841 tests, 1748 pass, 0 fail (rest skipped or suites). `p0-delta-check.test.mjs` 7/7.
- `test-window.test.sh` 57/57; `aws-test-journey.test.sh` 75 passed, 0 failed (the 10 S11 signer cases pass with deps).
- Not run (needs DB or CDK): `q440-g5-issue.integration.test.ts`, CDK synth of the two stacks, typecheck: UNVERIFIED, not claimed.

## (4) Missed-path search
- Grepped the 56 for surface tokens (direct-site, DIRECT_SITE, synth, SEED_ALLOWED_OPERATIONS, IAM, secretsmanager). Hits in OTHER (`ci-test-reusable.yml` test-list only, `business-only-journey.yml`, `kx-s04-applicant.*`, `q205` drill, `s10-plan-check`, `agent-roles-*`, `marketplacesplit-*`) are test lists, scratch/synthetic or unrelated checkers; none touches the protected surface or widens access. No unlisted path touches the surface. `apps/api/src/direct-site/**` non-test code unchanged.

## Verdict
APPROVE: the 56-path list is exact and nothing unsafe. Four statuses: review BUILT; TEST NOT_RUN; LIVE NOT_TOUCHED; activation NOT_ACTIVE (class D choice still the founder's). Evidence labels: MEASURED, CODE-READ, UNVERIFIED as marked.

worktrees removed: 1, kept: 0
