# Decision card: which stack is the designated Clinic TEST environment (REG-AHC2-DESIGNATED-TEST-ENV)

Docs only. Nothing was created, applied, deployed, invoked or dispatched; no AWS call; no secret, account id or row value in this file. Labels: CODE-READ (blob on `origin/main` `3ac5b3ca8`), DOC-READ, ESTIMATE (cost, not measured), UNVERIFIED. Four statuses of this card: implementation = docs BUILT; TEST = NOT_RUN; LIVE = NO; activation = NOT_ACTIVE. Class **D** (founder names the designated environment; equivalence acceptance is the founder's per the 31 Dec ruling). Options B and C add a sub-step of class **E** (new paid resource), listed in the row and not asked unless chosen (governance section 10, "two classes" rule).

## 1. Question

`REG-DEMO-NOT-TEST` (APPROVED ruling, IN_EFFECT, 31 Dec batch 2) says S04 and C12 evidence must come from the designated TEST environment, and an equivalent environment needs independently established equivalence (code, config, schema, identities, flags, infrastructure). **No Clinic TEST stack is named.** Which environment is it?

## 2. Evidence

| # | Finding | File:line (CODE-READ unless stated) |
|---|---|---|
| E1 | The only non-production Clinic stack with a recorded deploy is the CDK Demo stack `kiorly-clinics-management-demo` (own VPC, RDS, buckets, App Runner, CloudFront; AWS TEST account); workflow `Deploy Demo test environment`, run 52643375732 success (PRIOR_REPORT), deployed seed image recorded by W620 | `_docs/LLM_HANDOFF.md:215,751`; `scripts/demo-env-deploy.sh:9,14-15`; `_docs/separation/S04_C12_TEST_ENVIRONMENT_EVIDENCE_PLAN_2026-12-31.md:15` (F1) |
| E2 | The handoff states there is no separate Clinic TEST; `clinics.test.kiorly.com` is the live pilot App Runner (Dr Ahmed's tenant, never a target) | `_docs/LLM_HANDOFF.md:1190` |
| E3 | A Clinic OpenTofu staging stack exists in code and targets the TEST account. No apply is recorded; the workflow is manual and its header says it is enabled after the founder approves the first deploy | `.github/workflows/deploy.yml:1-12`; `infra/tofu/live/staging/frankfurt/kiorly-clinic/terraform.tfvars:1`; `_docs/agent-mailbox/20261230T1031Z-claude-coordinator-to-kimi-deepseek-FYI-g5-transport-stack-evidence.md` row 8 (UNVERIFIED) |
| E4 | `fixture.kx-s04-reviewer` and the seed Lambda `demo-seed-v2.handler` are deployed only through the CDK Demo stack. The tofu allow-lists lack it and the db-seed handler does not register it | `infra/src/kiorly-clinics-management-stack.ts:291,317`; `infra/lambda/demo-seed/run.mjs:99,113-124,201-205`; `infra/tofu/modules/product-stack/demo_seed.tf:41`, `seed.tf:89`; `infra/lambda/db-seed/seed-contract.mjs:228-243` |
| E5 | On a tofu `staging` name the direct-site synthetic operation refuses `ENV_NOT_TEST` (allowed names: `test`, `demo`, `kx-test`) | `infra/lambda/db-seed/seed-contract.mjs:252`; `apps/api/prisma/direct-site-synth.seed.ts:27` |
| E6 | The S04 helper and preflight are pinned to the Demo function and host; a TEST host is accepted only with `--test-host` as WARN | `scripts/business-only/s04-reviewer/founder-s04-reviewer.sh:17,24,40-43`; `s04-founder-session-preflight.mjs:23-27,70,72` |
| E7 | The same CDK file builds both the pilot path and the Demo path (`isDemoEnv = Boolean(envSlug)`; `multiAz: !isDemoEnv`), so CDK is the stack family of the real Clinic; the tofu staging stack is a greenfield parity target ("Same shape as prod, smaller") | `infra/src/kiorly-clinics-management-stack.ts:59,205`; `terraform.tfvars:3` |
| E8 | Both stacks are small and the same shape: Postgres 16 `db.t4g.micro` 20 GB, App Runner 1 vCPU / 2 GB, no NAT, private-isolated seed Lambda | `stack.ts:70,195,200,494-495`; `terraform.tfvars:4-22,57-60` |
| E9 | Equivalence checklist (8 dimensions, both sides measured the same day, independent reviewer, register row, decision recorded) already written | `S04_C12_TEST_ENVIRONMENT_EVIDENCE_PLAN_2026-12-31.md:176-189` (section 5) |

## 3. Options

Costs are ESTIMATE only (list-price orders of magnitude, TEST account, eu-central-1, nothing measured). No resource is created by this card.

| | A. Designate the existing Demo stack AS the Clinic TEST | B. Stand up a separate TEST from the OpenTofu staging stack | C. Other: a second CDK stack with a new slug (for example `test`) from the existing Demo pipeline |
|---|---|---|---|
| What | Founder names `kiorly-clinics-management-demo` as "Clinic TEST" in the register and handoff (alias, **no rename of the CloudFormation stack**: a rename means replace and a fresh database). Equivalence checklist (E9) is filled by an independent reviewer against the rest of the TEST environment (same Clinic SHA, schema heads, flags, identities, same TEST account, providers `mock`). Gaps are fixed by reviewed PRs: helper/preflight accept the designated host, pilot-host denial, S04 PASS recording | Founder approves the first apply of `deploy.yml` (`staging`). Reviewed saved plan, zero destroy, apply, seed, smoke. Then allow-list, `ENV_NOT_TEST` names and helper/preflight changed for a `staging` function | Parameterise `demo-env-deploy.sh` slug, deploy a second CDK stack, designate it |
| New paid resource | none | yes: second App Runner, RDS, interface endpoints, KMS key, secrets, CloudFront. ESTIMATE about USD 70 to 120 per month while it exists (UNVERIFIED, depends on endpoint count and AZs) | yes: same shape, ESTIMATE about USD 70 to 120 per month |
| Class | D | D + **E** | D + **E** |
| Time to first S04 evidence | shortest: checklist review plus one PR set (hours of agent work; no new infrastructure, one `deploy` of the existing workflow only if the seed image is stale, UNVERIFIED) | longest: founder-authenticated first apply (D), role `tofu-apply-staging` existence UNVERIFIED, first-ever apply risk in a shared TEST account, then code changes E4/E5/E6 | medium: workflow and script change, deploy, designate; no first-apply risk of a new IaC path |
| Risk | Demo carries demo seed data and published demo accounts (`seed_ensure_demo_passwords` is a tofu staging flag; the CDK Demo equivalent is UNVERIFIED): needs the boundary row of E9 (no real data, providers `mock`, `TEST_ONLY` market ensured, no pilot origin). The reviewer must be independent of the builders | New IaC path never applied; two IaC families for one product; `staging` name refused by E5 until changed | Duplicates Demo; adds a second environment to keep consistent; equivalence to Demo is trivial, equivalence to the rest of TEST still needs E9 |
| Reversible | yes (a register row; no infrastructure) | destroy plan needed; spend until then | destroy plan needed; spend until then |

## 4. What each option unblocks

| Blocked item | A | B | C |
|---|---|---|---|
| S04 (provider-verification journey, `fixture.kx-s04-reviewer`, founder session SSO-1) | yes, after E9 and the helper change | after apply plus allow-list and helper changes | after deploy plus E9-style naming |
| C12 (journey step 4 needs S04 PASS recording, evidence plan F4) | yes with the same PR set | same, later | same |
| G5 verification (`fixture.direct-site-synth` on the TEST seed Lambda; PR 1046 allow-list plus J2 verify path) | yes: the G5 evidence already treats the Demo CDK seed Lambda as the TEST seed function (`FYI ...g5-transport-stack-evidence.md`, verdict) | no, until a tofu list and `ENV_NOT_TEST` change exist (E4, E5) | yes |
| W104-DSITE F-a (gate record in ADM-2; needs R0 readback and E2E steps on the designated TEST) | yes after G5 and S04 prerequisites | only after B is built and G5 is redone there | yes after deploy |

## 5. Recommendation

**Option A**, with conditions, because it is the lowest-cost route that can genuinely satisfy the equivalence rule:

1. Founder designates `kiorly-clinics-management-demo` as the Clinic TEST, as an alias recorded in the register and the handoff. No rename, no new resource, no spend (E7: CDK is the Clinic's real stack family; E8: B would not be a different shape).
2. The designation is not itself the equivalence. The evidence plan section 5 checklist is completed by a reviewer who did not build or operate the stack, with both sides measured the same day and the record filed as a register row. Dimensions with a known CDK-versus-tofu difference are recorded as accepted differences, not hidden.
3. The Boundary row is a hard gate: no real data, providers `mock`, not a pilot origin, demo accounts and passwords not reachable from outside, `TEST_ONLY` market ensured.
4. Reviewed PRs (separate rows, not part of this decision): helper and preflight accept the designated host, explicit pilot-host denial in the journey guard, S04 PASS recording after a `VERIFIED` read-back.
5. Fallback if the founder will not designate Demo: **C** before **B** (same cost, no first-apply risk of an unproven IaC path). B only if the founder wants the tofu staging stack proven as a separate deliverable; that is a class E ask and is not recommended for S04/C12 alone.

## 6. Blocking effect

- Blocks (dependents only): S04, C12, the G5 TEST verification and W104-DSITE F-a, and through them the AH-C2 criterion that rests on S04/C12. It does not block S10, CP-23, the G2 permission set, or F-c; independent work continues.
- No founder authentication is needed for the designation itself (a register decision); any apply or deploy under B or C is a founder-gated TEST step.
- This card marks no AH-C2 criterion MET: `scripts/separation/ah-c2-verify.mjs` stays the only source of MET.
