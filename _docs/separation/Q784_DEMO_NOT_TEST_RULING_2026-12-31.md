# Q-784 coordinator ruling record: Demo is NOT-SATISFIED-BY-DEMO for S04 and C12 (31 Dec 2026)

Docs only. Nothing was created, applied, deployed, invoked or dispatched; no AWS call; no secret, account id or row value. Labels: DOC-READ, CODE-READ (origin/main `c4f6658ab`), UNVERIFIED. Four statuses: implementation = docs BUILT; TEST = NOT_RUN; LIVE = NO; activation = NOT_ACTIVE. This file marks no AH-C2 criterion MET (`scripts/separation/ah-c2-verify.mjs` is the only source of MET).

## 1. Ruling

- Source: founder decision batch 2 of 31 Dec 2026, item 4, recorded as `REG-DEMO-NOT-TEST` (APPROVED ruling, IN_EFFECT) in `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`, section "2026-12-31 founder decisions (batch 2)"; order `_docs/agent-mailbox/20261230T1026Z-claude-coordinator-to-all-ORDER-founder-decisions-batch-2-2026-12-31.md`.
- Q-784 asked whether evidence labelled `TEST (Demo stack)` satisfies S04 in C12. **Ruling: NOT-SATISFIED-BY-DEMO.** Demo is supplementary or debugging evidence only. S04 and C12 acceptance needs evidence from the designated TEST environment, or from an environment whose equivalence is independently established. Demo results never auto-count.
- This supersedes the "PROPOSED ruling" in `S04_SYNTHETIC_PROVIDER_REVIEW_PACK_2026-12-31.md` (gap row "Demo vs TEST host"); the recommendation that Demo evidence be labelled `TEST (Demo stack)` and satisfy S04 is withdrawn. The label `TEST (Demo stack)` must not be used for acceptance evidence; use `DEMO_SUPPLEMENTARY`.
- Closes S04-G4 (checklist `FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST_2026-12-31.md`, E9). Does not close S04 itself.
- Founder checklist item 1 ("shared TEST host") wording: unchanged in meaning; the Demo host is not a substitute.

## 2. What still needs founder input

One class D row stays PENDING APPROVAL: **`REG-AHC2-DESIGNATED-TEST-ENV`** (card `DESIGNATED_TEST_ENV_DECISION_CARD_2026-12-31.md`): which environment is the designated Clinic TEST for S04/C12.

- Earlier recommendation, option A: designate the existing CDK Demo stack `kiorly-clinics-management-demo` as a TEST alias (no rename, no new resource, no spend). After the ruling, a label is not enough: designation is not equivalence. Option A is valid only together with an independently established equivalence record (section 3).
- Options B (new TEST from the OpenTofu staging stack) and C (second CDK slug) each add an ESTIMATE of about USD 70 to 120 per month (UNVERIFIED) and a class E sub-step, asked only if chosen. Fallback order: C before B.
- Not asked of the founder: the helper/preflight, TEST allow-list and pilot-host-denial PRs, and the S04 PASS recording are agent work (Q-819 and its proposed rows). No founder attendance is requested while a sitting is NOT READY.
- Blocks only: S04, C12, G5 TEST verification, W104-DSITE F-a. S10, CP-23, G2 and F-c continue.

## 3. Equivalence checklist and evidence sources

Source: `S04_C12_TEST_ENVIRONMENT_EVIDENCE_PLAN_2026-12-31.md` section 5. Each row is measured on both sides the same day by a reviewer who did not build or operate the compared environments, and filed as a register row (compared SHAs, reviewer, method) plus a coordinator or founder acceptance. Known differences are recorded as accepted differences, never hidden.

| # | Dimension | Evidence to record (MEASURED, both sides) | Evidence source / known difference (CODE-READ) |
|---|---|---|---|
| 1 | Code | same Clinic head SHA, web `build-id.json`, API image digest, seed function `CodeSha256` and handler, lockfile and shared-library pins | deploy workflows differ (`deploy-aws-demo.yml` vs `deploy.yml`); function hash read by the founder helper (`s04-founder-session-preflight.mjs`) |
| 2 | Config | non-secret env keys and values for API and seed (`KIORLY_ENV`, `ENV_TAG`, `SEED_*`, `MODE`, `DEMO_SEED_ALLOWED`, provider modes), flag snapshot, logging and retention | `SEED_ALLOWED_OPERATIONS` differ (`infra/src/kiorly-clinics-management-stack.ts:317` vs `infra/tofu/modules/product-stack/demo_seed.tf:41`) |
| 3 | Schema | `prisma migrate status` clean on both; migration heads equal (`c13-heads.mjs`); enum and extension parity | seed steps differ (`demo.seed` vs TEST data) |
| 4 | Identities | IAM roles and trust, four DB roles per database, platform roles, tenants and users the S04 steps use, authenticator policy (`PRIVILEGED_MFA_*` unchanged), scoped session role | different stack identities and role names; `fixture.kx-s04-reviewer` only in the CDK seed (`infra/lambda/demo-seed/run.mjs:99,113-124,201-205`) |
| 5 | Flags | every flag value and gate evidence row for the flags the 20 journey steps touch; `LAUNCH_LOCKED` and MFA-gated flags unchanged on both | not measured |
| 6 | Infrastructure | account class, region, network shape (isolated subnets, endpoints, no NAT), DB engine and version, KMS and secrets paths, CloudFront origin, upload backend | CDK stack vs OpenTofu module; both small, same shape (`stack.ts:70,195,200`; `terraform.tfvars`) |
| 7 | Boundary (hard gate) | not a pilot origin; no real data; providers `mock`; `TEST_ONLY` market ensured; demo accounts and passwords unreachable from outside | Demo seed Lambda `MODE=mock` (CODE-READ); TEST side UNVERIFIED |
| 8 | Governance | equivalence record filed as a register row; acceptance decision recorded; Demo results not counted before it exists | none |

## 4. Follow-up rows (proposed, not created here)

Per evidence plan section 4: (a) designation plus equivalence decision (founder, row above); (b) TEST allow-list and helper/preflight parameterisation PR; (c) S04 PASS recording after a `VERIFIED` read-back; (d) pilot-host denial in the journey guard. Q-819 (kimi, claude) owns evidence planning and collection.
