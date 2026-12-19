# Deploy path audit (V20 G19), 19 Dec 2026 UTC

Method: default-branch workflow files of 11 Kiorly repos read with `gh api` (read-only), repo variables and secrets read by NAME only, environments, branch protection and rulesets queried, run history sampled, local scripts grepped. Reproduce workflows with `npm run launch:audit`. Evidence label: VERIFIED for file and API facts; UNVERIFIED for AWS-side IAM trust (not read; AWS TEST only).

## Headline
1. KNOWN RISK, Clinic live pilot: `Deploy to AWS` (`kiorly-clinic/.github/workflows/deploy-aws.yml`) deploys the stack `kiorly-clinics-management`, which holds the live pilot organisation with real data. It is `workflow_dispatch` only on `main` (the file states push deploys are disabled, BE-06; all 21 recorded runs have event `workflow_dispatch`, latest 18 Dec). The statement in AGENTS.md and the handoff, "a push to Clinic main deploys the live pilot", is NOT supported by the workflow file or the run history; the real exposure is a manual dispatch by any agent or the owner. Deploy behaviour is not changed by this audit; the guard PR closes it (target `clinic-live-pilot`) and merging it will make `Deploy to AWS` refuse until the launch is approved. Report before merging.
2. No GitHub environment protection exists in any audited repo (only `kiorly-contracts` has an empty `production` environment). `staging` and `production` referenced by the tofu workflows are auto-created without reviewers on first use. No branch protection and no rulesets on any repo (public repos on Free could have both).
3. The tofu staging and production apply workflows are inert today only because the repository variables `AWS_TOFU_APPLY_STAGING_ROLE_ARN` and `AWS_TOFU_APPLY_PROD_ROLE_ARN` are not set (no variables exist in any repo). Setting one variable would arm them.
4. The TEST host and the live pilot share one AWS account, so account-level isolation does not exist; classification must be by stack and resource name.

## Path inventory
| Repo | Path | Trigger | Reaches | Guard target | Verdict |
|---|---|---|---|---|---|
| clinic | `deploy-aws.yml` Deploy to AWS | dispatch (input deploy_scope) | LIVE PILOT stack, real data | `clinic-live-pilot` (gated) | RISK, closed by guard PR |
| clinic | `deploy-aws-demo.yml` | dispatch | synthetic Demo stack `kiorly-clinics-management-demo` | `clinic-demo-test` | TEST |
| clinic | `deploy.yml` tofu staging | dispatch | staging stack, role var unset | `tofu-staging` (gated) | inert, closed |
| clinic | `release.yml` tofu production | dispatch (tag) | production stack, role var unset, `production` env unprotected | `tofu-prod` (gated) | inert, closed |
| clinic | `infra-plan.yml`, `drift.yml` | PR, dispatch | read-only plan role | none needed | read-only |
| clinic | `deploy-aws.yml` post_deploy_diagnostics, cursor_investigate_deploy | after a failed deploy | read-only AWS diagnostics; failure logs and CURSOR key to a third-party agent | none | note: log egress |
| marketplace, pharmacy, lab, dental, radiology, account | `deploy-kx-test.yml` | `workflow_run` (CI success on main) + dispatch with free `ref` input | shared kx-test host, kx-test S3/ECR/CloudFront | `kx-test:<product>` | TEST, automatic by design |
| pharmacy, lab, account, marketplace | `deploy.yml` tofu staging | dispatch | staging, role var unset | `tofu-staging` | inert, closed (marketplace pending) |
| pharmacy, lab, account, marketplace | `release.yml` tofu production | dispatch (tag) | production, role var unset | `tofu-prod` | inert, closed (marketplace pending) |
| workspace | `kx-test-release.yml` (reusable, called as `@main` by four repos) | workflow_call | SSM release to the shared TEST host | `kx-test:release-host` | TEST; mutable `@main` ref: whoever pushes workspace main controls the release job |
| workspace | `e2e.yml`, `architecture.yml`, `public-sites-uptime.yml`, `security-scan.yml` | cron, dispatch | tests and probes only | none | no deploy |
| contracts | `publish.yml` | dispatch (tag) | immutable GitHub Packages publish | `package-publish` (gated) | closed by guard PR |
| migration-hub, business-mobile, patient-identity, pay-contract | CI only | push, PR | none | none | no deploy |
| laptop | Clinic `scripts/deploy-aws.sh`, `npm run infra:deploy*`, `sync:aws:deploy` | manual with local AWS credentials | live pilot stack (default credentials resolve to the main account) | cannot be guarded in-repo | OPEN, procedural |
| laptop | workspace `infra/tofu/deploy/scripts/deploy.sh`, `gha-kx-test-release.sh`, `kx-deploy.sh` | manual | shared TEST host | none | TEST host |
| laptop | workspace `infra/tofu/envs/public-sites/release.sh` | manual, needs Huawei OBS keys | public websites bucket; refuses builds that name test hosts | none | OPEN, procedural (no keys on this machine assumed) |
| laptop | EAS (`eas.json` production profile, channel production) in business-mobile and marketplace mobile | manual with EAS account | store builds and OTA channel | none | OPEN, procedural; no workflow exists |
| any | direct push to `main` editing a workflow, or dispatch of a branch that removes the guard | git | everything above | n/a | OPEN: no branch protection; role trust on `ref:main` UNVERIFIED |

## Fail-closed design (implemented as additive PRs, not marketplace)
Guard bundle `scripts/launch-block/` (guard, evaluator, schema, policy) and a first step before credentials in each deploy-capable job. TEST targets pass only with kx-test resource names; every other target, including unknown ones, needs evaluator ELIGIBLE plus a matching founder approval for the exact target, repo and SHA. See README.md in this folder for rules and residual risk.

## Marketplace (not changed; PR backlog rule)
Needed later (a ready patch is in `marketplace-launch-block.patch`): add `scripts/launch-block/*` via `node launch-gates/tools/sync-block.mjs --to <marketplace>`; guard step `kx-test:platform` with `--resources "$KX_ECR_REGISTRY $WEB_BUCKET $APEX_BUCKET $KX_ADMIN_BUCKET $KL_ADMIN_BUCKET"` before the first credentials step in `deploy-kx-test.yml`; guard steps `tofu-staging` in `deploy.yml` and `tofu-prod` in `release.yml`. Also review `apps/mobile/eas.json`, `drain-superseded-ci.yml` and `infra-plan.yml` (read-only).

## Server-side options (need the founder; none applied)
- Create GitHub environments `production`, `staging` and `clinic-live-pilot` with required reviewers and add `environment: clinic-live-pilot` to `deploy-aws.yml` (changes deploy behaviour; free on public repos).
- Rulesets on `main` requiring a pull request and the CI check (changes the agreed no-branch-protection operating rule).
- AWS: trust policy conditions on `repo` and `ref:refs/heads/main`, separate role for TEST (kx-test resources only) versus the pilot stack, permissions boundary denying the pilot stack to the TEST role. This is the only control that survives a modified workflow.
- Remove or scope long-lived local AWS credentials so laptop scripts cannot reach the pilot stack.
