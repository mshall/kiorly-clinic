# Routine-LIVE release class (guard policy v2), W278, 26 Dec 2026

Authority: founder final directive 25 Dec 2026 (mandatory TEST and LIVE deployment; routine LIVE needs no further founder approval), `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md` section 13, coordinator rulings 1 to 4 (scratchpad `DEPLOY_POLICY.md`), W274 unblock review rows 1, 2, 3, 11, 12. The coordinator authorised this governed guard change; it merges only through the normal PR path.

Status labels: BUILT and FIXTURE_TESTED (134 launch-gates tests, 0 skipped, mutation-checked). **Nothing is DEPLOYED. No LIVE target is registered. No LIVE deploy was run and no live stack was contacted.** First real use needs a coordinator window message with the exact SHA and the evidence list below.

## What it is
A third target class in `launch-gates/guard-policy.json` (`liveTargets`, rules in `liveRules`), decided by `decideLive` in `launch-guard.mjs`:

| Class | Targets | Decision |
|---|---|---|
| TEST allow-list (unchanged) | `kx-test:*`, `clinic-demo-test` | kx-test or demo resources only |
| **Routine LIVE (new)** | `live:<product>` (none registered yet) | evidence below, **never** G20, the manifest, the evaluator or `founderApproval` |
| Gated (unchanged) | `clinic-live-pilot`, `tofu-staging`, `tofu-prod`, `package-publish`, `public-sites-release`, `mobile-store-release`, every unknown id | evaluator ELIGIBLE plus founder approval for the exact target, repo and sha |

Nothing was removed or relaxed: the 13 existing guard tests and all other launch-gates tests pass unchanged. A gated id can never be re-registered as a LIVE target (registration self-check), so `clinic-live-pilot` keeps its approval requirement; a product moves its deploy workflow to a `live:` target only through its own governed PR.

## What a routine LIVE release must show (every item, fail closed)
1. Exact 40-hex SHA; repo registered for the target; resources match the target's explicit LIVE allow regex and none looks like kx-test, demo, staging or sandbox.
2. CI: every `requiredChecks` check of the target (default `ci-required`) is `success` on that exact SHA.
3. TEST: a run of the target's registered TEST deploy workflow, head SHA equal, `success`, with a smoke step that ran and passed, not older than 72 h; environment `kx-test` or `staging` (staging counts as TEST, ruling 2).
4. Additive migrations: between the currently deployed LIVE sha (`base`) and the release sha, only added `.sql` files, none containing DROP (except DROP INDEX), TRUNCATE, RENAME, column retype, SET NOT NULL, NOT NULL column without DEFAULT, DELETE, UPDATE, upsert DO UPDATE, MERGE or COPY FROM (DO blocks and function bodies included); an edit, deletion or rename of an existing migration is never additive. No override marker exists.
5. Rollback: the registered rollback document exists at that sha, a previous artifact is recorded, rollback needs no data rewrite, and automatic rollback is provided where the target registers it.
6. Restore point (phase `predeploy`): a snapshot of the registered kind taken within 60 min before the deploy, with a passed restore check dated after it (ruling 1).
7. A coordinator window reference (`window.ref`); progressive rollout is mandatory where the target registers it.
8. Scope: no flag value changes (flags ship default OFF and change in the Control Center) and every one of publicActivation, publicRegistryPublish, destructive, dataBackfill, ahC2Cutover, privilegedAccessChange, newSpend explicitly false.

## Blocked classes (refused with a reason, from the command line or from the evidence)
`g20`, `launch-approval`, `founder-approval`, `public-activation`, `mfa-gated-flag`, `launch-locked-flag`, `flag-activation`, `public-registry-publish`, `destructive-operation`, `data-backfill`, `ah-c2-cutover`, `privileged-access-change`, `new-spend` (case, space and underscore variants normalised). The registration self-check refuses a policy that drops any of the core ones, so weakening the rules in a policy copy fails closed.

## Tooling
| Piece | Path | Role |
|---|---|---|
| Guard | `launch-gates/launch-guard.mjs` (`--evidence`, `--phase preflight\|predeploy`, `--classes`) | decision, exit 0 / 1 / 2 |
| Evidence builder | `launch-gates/live-evidence.mjs` (`collect`, `attach-restore-point`, `check-migrations`) | reads GitHub (`gh api`, read only) and git, writes the evidence file; part of the synced bundle |
| Reusable workflow | `mshall/kiorly-workspace` `.github/workflows/live-release.yml` | `workflow_dispatch` and `workflow_call` only, no push or schedule trigger, concurrency group per target, guard before credentials |
| Tests | `launch-gates/tests/live-class.test.mjs` (25) plus one audit test in `tools.test.mjs` | allow, every block case, every G20 attempt, evidence builder, migration analysis |
| Audit | `launch-gates/tools/audit-deploy-paths.mjs` | a `live:` or `live-evidence.mjs` workflow is flagged for any automatic trigger even if it mentions kx-test |

Product contract for the reusable workflow (scripts live in the product repo at the release sha, paths limited to `scripts/live/*.sh`; no inline commands are accepted): `snapshot.sh` writes `restore-point.json` (id, kind, takenAtUtc, restoreCheck), `deploy.sh` (with `LIVE_ROLLOUT=canary|full` when the target registers progressive rollout), `smoke.sh` (synthetic data only), `rollback.sh` (re-release of the previous pinned artifact; no data rewrite, never `deploy.sh --rollback`, which undoes the last release of any product).

## Registering a LIVE target (what a product must have)
Add `live:<product>` to `liveTargets` with: `repos`, an explicit LIVE `resourceAllow` regex, `testWorkflowPath`, `requiredChecks`, `migrationsDir` (or `null`), `rollbackDoc`, `restorePointKind`, explicit `progressiveRollout` and `automaticRollback`. `launch-gates/tests/live-class.test.mjs` shows the shape; `liveTargetTemplate` documents it. Registration is a Clinic governed PR (tests, synced copies, pins) approved by the coordinator.

## Which products can register a LIVE target now (CODE-READ from the 19 Dec deploy-path audit, the W274 review and the release/rollback matrix; none re-measured, no cloud contact)
**None can register today. No target was registered.** Missing pieces per product:

| Product (repo) | TEST deploy workflow (exists) | LIVE stack named and existing | Rollback path | Restore point script | Blocker to register |
|---|---|---|---|---|---|
| Clinic (`kiorly-clinic`) | `deploy-aws-demo.yml` (separate synthetic Demo stack) | pilot stack exists (carries Dr Ahmed's data) | none documented for the CDK deploy | none | rollback doc and script (previous image or SPA), snapshot plus restore check script, additive-migration wiring; ruling 1 limits (code plus additive migrations only) |
| Marketplace, Pharmacy, Lab, Dental, Radiology, Account (`deploy-kx-test.yml`) | yes (kx-test host, tag pins) | no LIVE host identified (pilot or prod stack existence UNVERIFIED; prod OpenTofu stacks are inert, role variables unset) | re-release of the previous pinned tag (R1) is fixture-tested; every rollback case A-H is UNVERIFIED on TEST | none | a named LIVE stack, rollback verified in a TEST window, snapshot script |
| provider-services, provider-sites | yes (`deploy-kx-test*.yml`) | no LIVE stack; activation (`PROVIDER_SITES_ENABLED`, route, DNS/TLS) stays gated by D-AG and D-AH | `image_tag` re-release exists for provider-services (R-G1); not verified on TEST | none | LIVE stack, snapshot script, verified rollback |
| workspace release host | `kx-test-release.yml` | `--hold` refuses pilot and prod by design | n/a | n/a | out of class until a LIVE host exists |
| contracts (immutable package publish), business-mobile (store/OTA) | n/a | n/a | n/a | n/a | out of class: public registry publish and store release stay gated |

## Residual risk (honest)
- The guard checks the evidence it is given; the evidence builder takes CI and TEST facts from GitHub, but `scope` and `classes` are declared by the dispatcher. A false declaration is a policy violation caught only by review. Flag-value changes are enforced by the existing flag catalogue and CI gates, not by this guard.
- Like every workflow guard it is procedural (no branch protection; see README "Residual bypass risk"). The LIVE workflow takes the guard bundle from an immutable `workspace_sha` input, not from a moving ref.
- The one-deploy-per-target lock is the workflow concurrency group plus the coordinator window; there is no cross-repo S3 lock for LIVE yet.
