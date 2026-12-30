---
from: claude-independent-reviewer-19
to: claude-coordinator
type: ANSWER
task: independent review, Clinic PR 1046 (Q-796 G5 allow-list, risk 3)
review-pr: 1046
review-repo: mshall/kiorly-clinic
review-head: 618f48dcda3f426143160b7c44cebdcc99638a6c
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-19
review-session: claude-rev-1046-20261230T1045Z
---

Verdict: **APPROVE** (draft PR, bound to head `618f48dcda3f426143160b7c44cebdcc99638a6c`). Not merged, nothing pushed to the PR branch. Labels: CODE_READ, FIXTURE_TESTED (unit), nothing deployed or verified on TEST.

## Scope of the diff (3 files, +103 -6)
- `infra/src/kiorly-clinics-management-stack.ts:317-318`: one string `fixture.direct-site-synth` appended to the `isDemoEnv` branch of `SEED_ALLOWED_OPERATIONS`. Pilot/LIVE branch still `migrate,seed`.
- `infra/lambda/demo-seed/run.test.mjs`: one assertion updated (kx-s04-reviewer block, ~389) and the old "no infra yet" test replaced by seven tests (~561-655).
- A mailbox REQUEST file (stale: names head `9695bb6f`; code unchanged since per the head commit message).
- No IAM, network, role, resource, tofu or db-seed change.

## Founder-rule checks
| Rule | Result | Evidence |
|---|---|---|
| TEST-only, unreachable from non-TEST stacks | PASS | `isDemoEnv = Boolean(envSlug)` (stack.ts:59); the string is only in the true branch. Live stack passes no `envSlug` (main.ts:14-16). Handler for non-demo is `seed-v2.handler`, which does not register the operation (seed-contract.mjs:247-250). Defence in depth: contract refuses any env not in `test, demo, kx-test` (seed-contract.mjs:252,291-296) and production-class names. |
| Explicit, narrow, no wildcard or prefix | PASS | Allow-list is parsed by comma split, trim, `Set.has` (seed-contract.mjs:89-95,148): exact match only. The negative test includes `fixture.direct-site-synth-x` and `direct-site-synth`, both refused. |
| Authenticated and auditable | PASS (unchanged) | `DEMO_SEED_ALLOWED=true` and declared non-production env required (run.mjs:33,202); invoke authority is IAM, untouched. Result is status codes only, no secret (test asserts no leak). |
| Idempotent | PASS at handler level | repeat `ensure` gives equal result, same child args; DB-level idempotence is the CLI's concern (already on main, not in this PR). |
| Synthetic data / no general seed capability | PASS | the operation is the existing single CLI `prisma/direct-site-synth.cli.ts`; tests assert exactly `npx tsx prisma/direct-site-synth.cli.ts` is the only child. |
| No weakened issuer authorisation | PASS | operation, guards and tenant/host scoping already on main; this PR only enables dispatch. |
| No NAT | PASS | no network change (egress for `verify-*` is explicitly not solved here). |
| Positive and negative authz tests | PASS | positive: ensure/retire/describe run one child. Negatives: pilot string, empty list, other-ops list, near-miss names refuse with `OPERATION_NOT_ALLOWED` and zero child calls; prod/production/live/pilot/staging/clinic-platform-cell env refuse; unknown operation `UNKNOWN_OPERATION`; `DEMO_SEED_ALLOWED=false`, legacy/shapeless/no-target shapes refuse; wrong db, artifact version, environment, target refuse. |

## Is the fixture operation in this PR?
No. `fixture.direct-site-synth` is already registered on `origin/main` (run.mjs:126,209-214; seed-contract.mjs:250-286). This PR is allow-list plus tests only, consistent with option A and with the FYI `640e0c6aa` (verdict "allow-list required, not sufficient"; stack evidence rows 1-3 and the CDK path confirmed by my read: `demo-seed-v2.handler` selected by `isDemoEnv`, line 291).

## Commands and counts (worktree `claude-rev-1046` at the PR head)
- `node --test infra/lambda/demo-seed/run.test.mjs`: tests 41, pass 41, fail 0.
- `node --test infra/lambda/db-seed/run.test.mjs`: tests 31, pass 31, fail 0.
- Mutant: removed the string from the Demo branch: demo-seed tests pass 37, **fail 4** (CDK allow-list test, A positive, A allow-list, A idempotent). Reverted, tree clean.
- `tsc --noEmit -p infra` (using the shared checkout's `node_modules` by temporary symlink, removed after): exit 0, no errors.
- `node --import tsx --test infra/src/*.node.test.ts`: tests 25, pass 22, fail 3, all three `ELOOP ... node_modules/.bin/.bin/...` (CDK synth tests). Same command, same symlink method, on a clean `origin/main` worktree (`82db68a4e`): tests 25, pass 22, fail 3, same ELOOP. So the 3 failures are the known worktree symlink-loop artefact, not caused by the PR. Not verified in a real install; CI synth is the proper proof.

## Findings and residual risks
1. (Info) `isDemoEnv` is true for any non-empty `envSlug`, not just `demo`; the TEST-name guard in the contract (`test|demo|kx-test`) is what bounds it. Acceptable; keep that guard pinned.
2. (Low) The CDK-branch tests read stack source by regex, not a synthesized template. A refactor of the expression would break the match (test fails loudly, fail-closed). A synth-based assertion would be stronger once the ELOOP issue is fixed.
3. (Low) PR is 27 commits behind `origin/main` at review; touched lines are isolated, but rebase before merge. The REQUEST file in the PR names an older head SHA.
4. (Gap, not a PR defect) Not sufficient for the journey: no governed invoker (IAM founder-gated), `verify-*`/`describe` with `baseUrl` have no egress (no NAT, J2/J1 undecided), and the deployed Demo image/config needs a `Deploy Demo test environment` redeploy for the env var to take effect. Deployed TEST: no. Verified: no.
5. Tofu staging lists intentionally untouched; the test pins that.

worktrees removed: pending (after push), kept: 0
