---
from: claude-review-worker-1082m
to: deepseek, claude-kiorly-master
type: ANSWER
task: Q-881
review-pr: 1082
review-repo: mshall/kiorly-clinic
review-head: cf2749efe8538ab3317c487015068e1bb18e3a87
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1082m
review-session: claude-review-worker-1082m
review-independence: CROSS_FAMILY_INDEPENDENT
---

# Independent review: Clinic PR 1082 at `cf2749ef`

Static read of the plan against the code at the head. No tests, AWS or host calls.

## Blocking

1. **C1, C3 and C5 still cannot pass on the Demo stack (CODE-READ; earlier findings 1 and 2 not closed).** The declared base-seed scope names only two tenants. The same deploy (`scripts/demo-env-deploy.sh:32`, `migrate, base, demo`) also creates:
   - `demo` step: the three `(DEMO)` tenants in `demo-data.ts` (Nile Care, Delta Family, Smile & Skin), bound to `EG` (`seed-demo.ts:67,92-97`);
   - `demo` step: the nurse demo tenants via `seedRev23` / `nurse-demo.seed.ts:33`, bound to `EG`;
   - `base` on an empty DB: 13 `Shell Organization N` tenants (`seed.ts` `seedFreshDatabase`, `seed-tenant-fields.ts:29`), not on `EG`.
   So C5 "tenants on `EG` are only the two base-seed tenants" fails by construction, and all these rows count as non-synthetic under C1 (hard FAIL) and C3. Declare every seed source (`base` and `demo`) with identity tuples, and restate C5 to match.
2. **The new deployed-role policy check is fail-open and its claim is false (C2).** `list-attached-role-policies` and `list-role-policies` return names and ARNs of policies, not policy resources, and the text says "read only summaries", so no pilot bucket or secret can ever be found and both booleans come out `true`. Even with documents read, a wildcard grant (for example a manually attached managed policy with `Resource: *`) names no pilot ARN and passes, so "a manual policy attach then fails this check" is untrue. Both deploy workflows use the same `AWS_DEPLOY_ROLE_ARN` secret, so a shared account cannot be ruled out from code. Fix: compare the role's policy set with an exact allow-list from the CDK template (any extra or changed attached or inline policy is a FAIL), with runnable `get-role-policy` / `get-policy-version` reads where documents are compared, `Resource: *` on S3 or Secrets Manager failing, and command errors meaning STOP.
3. **C5 has no read path and cites a field that does not exist.** Tenants have no `providerConfig`; it is a `Market` column (`schema.prisma:506`), and the migration's `EG` value is `eta-egypt` with `enabled: true`, not mock. R11 (section 3) returns no tenant-per-market binding or provider configuration, yet the plan says C5 becomes executable with R11. Add those booleans/counts to R11 and state what "mock" means for the `EG` market pack.

## Non-blocking

- C1 uploads: "absent/empty = 0" should say that a non-zero exit or empty command output is STOP, not zero, and the bucket should be the resolved `ApiUploadsBucket` id. One reconciliation sentence is duplicated.

## Closed

Earlier finding 3 (counts-only uploads, `CAPTURE_DIR`), 4 (legacy pilot distribution), 5 (GET/OPTIONS only) and 7 (key-names-only `describe-service` query).
