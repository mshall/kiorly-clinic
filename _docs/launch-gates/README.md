# Kiorly launch gates G01-G20: manifest, evaluator and deploy-boundary block (V20 section 15)

Status labels in this file: BUILT, FIXTURE_TESTED, UNVERIFIED. Nothing here is DEPLOYED. Launch stays NO-GO. This tooling never promotes anything.

## What exists
| Piece | Path | Purpose |
|---|---|---|
| Manifest schema | `launch-gates/launch-manifest.schema.json` | One record per gate: owner, applicable repos, SHA/digest set (`evidence.shaSet`), environment, executable command, expected and actual, UTC time, artifact link, validity window, blocker, retest, reviewer. Statuses PASS, FAIL, BLOCKED, STALE, NOT_RUN. |
| Manifest data | `launch-gates/launch-manifest.json` | G01-G20 for the observed candidate (main heads at generation time). Computed conservatively from live evidence. |
| Evaluator | `launch-gates/launch-eval.mjs` | Independent re-derivation of every status from the evidence. Zero dependencies. Exit 0 only for ELIGIBLE_FOR_FOUNDER_REVIEW, 1 for NO_GO, 2 for an invalid manifest. It cannot promote and never reads founder approval to grant eligibility. |
| Fingerprints | `launch-gates/tools/fingerprint.mjs` | Content-addressed fingerprints of contracts, flags, config, migrations and infrastructure (from `git ls-tree`) for STALE detection. Not yet recorded in the candidate, so evidence that depends on them reads STALE (fail closed). |
| Deploy guard | `launch-gates/launch-guard.mjs` + `guard-policy.json` | Fail-closed block placed before credentials in every deploy-capable workflow job. |
| Path audit | `launch-gates/tools/audit-deploy-paths.mjs` | Reads every workflow of the Kiorly repos (read-only `gh api`) and fails if a deploy-capable workflow has no guard or an automatic trigger on a non-TEST target. |
| Bundle sync | `launch-gates/tools/sync-block.mjs` | Copies or drift-checks the guard bundle (guard, evaluator, schema, policy, `live-evidence.mjs`) into `scripts/launch-block/` of the other repos. |
| Tests | `launch-gates/tests/*.test.mjs` | 67 tests, zero skips (V20.2 s13 run, 25 Dec 2026), mutation-checked (removing a check makes a negative test fail; `staleness.test.mjs` deletes each stale check from the source and proves the drift goes undetected). CI: `.github/workflows/launch-gates.yml`. |
| Probes | `launch-gates/gate-probes.json` | Declarative, per gate: which read-only observations count and at which ladder level (IMPLEMENTED < MERGED < CI_VERIFIED < FIXTURE_TESTED < DEPLOYED_TEST < RUNTIME_VERIFIED < E2E_VERIFIED < COMPLETE). |
| Fact collector | `launch-gates/tools/collect-facts.mjs` | Read-only (`git ls-remote`, `gh api`): repo heads, content fingerprints, contract and runtime versions, PR and CI observations, deploy-path audit, evidence-record validity. Writes `launch-gates/evidence/facts.json`. |
| Deriver | `launch-gates/tools/derive.mjs` | Derives manifest statuses, the evidence registry and the tracker from the facts. A PASS needs a valid REAL_TEST record `launch-gates/evidence/<GATE>.json` AND an evaluator current PASS. G20 and founder approval are reserved: copied, never set. |
| Stale detection | `launch-gates/lib/staleness.mjs`, `ledger-check.mjs` | A registry row becomes STALE when a referenced repo SHA, contract version, or config/migration/contracts/flags/infrastructure fingerprint differs from the current observation, or the evidence expired. `ledger-check.mjs` also fails on any hand-set status (registry or manifest differs from the re-derivation). |

Commands: `npm run launch:test`, `npm run launch:eval`, `npm run launch:audit`.

## Evaluation rules (only a current PASS counts)
A declared PASS is downgraded unless all hold: evidence exists with an artifact link; no standing blocker; `actual` equals `expected`; `skipped` is 0; evidence kind is accepted for the gate (default REAL_TEST; MOCK or `mockOnly` never counts); evidence environment is in the gate's allowed list; reviewer set and different from the owner where required; every applicable repo has an evidence SHA equal to the candidate SHA; every fingerprint the gate depends on (contracts, flags, config, migrations, infrastructure) equals the candidate fingerprint and is recorded; evidence is neither expired (`validUntilUtc`) nor older than `maxEvidenceAgeHours`; timestamp is not in the future. `--check-remote` (or `--remote-heads file`) additionally marks gates STALE when a candidate repo's remote head moved. A missing gate is NOT_RUN. Malformed input is INVALID (exit 2).

Negative tests prove refusal for: missing gate, failed gate, declared PASS with different actual, blocked, not-run, stale SHA, moved candidate, changed contracts/config/flags/migrations/infrastructure, uncomputed fingerprint, expired and too-old evidence, skipped test, mock-only evidence, fixture or document evidence, incompatible environment, no evidence, no artifact, standing blocker, missing or self reviewer, future timestamp, moved remote head, malformed manifest, and founder approval used to bypass the evaluator.

## Deploy-boundary guard (independent of product flags)
`node scripts/launch-block/launch-guard.mjs --target <id> --repo <name> --sha <sha> [--resources "..."]` runs as a step before `configure-aws-credentials` (or before `npm publish`). Policy in `guard-policy.json`:
- TEST allow-list (`kx-test:*`, `clinic-demo-test`): allowed only if the repo is registered for the target and every named resource matches kx-test (or the synthetic Demo stack) and none looks like prod, production, live, pilot or public. `--resources` is mandatory.
- Routine LIVE (`live:<product>`, policy v2, none registered yet): allowed only with the evidence in `LIVE_RELEASE_CLASS.md` (exact-SHA CI green, same SHA verified on TEST, additive migrations, fresh restore point, rollback, coordinator window). It never reads the manifest, G20 or `founderApproval`, and refuses public activation, MFA-gated and LAUNCH_LOCKED flags, flag activation, public registry publish, destructive operations, data backfills and the AH-C2 cutover.
- Everything else, including unknown targets (`clinic-live-pilot`, `tofu-staging`, `tofu-prod`, `package-publish`, ...): the guard fetches the manifest from Clinic `main` over HTTPS, runs the evaluator, and allows only when the verdict is ELIGIBLE_FOR_FOUNDER_REVIEW AND `founderApproval` names this candidate, this target, this exact repo SHA and has not expired. Fetch error, parse error, missing file or any exception refuses. `LAUNCH_GUARD_*` variables are ignored and reported; there is no override flag.
- After a `clinic-live-pilot` refusal, post-failure diagnostics append the launch-guard log and skip the stale AWS snapshot. The Cursor post-mortem skips auto-fix PRs for `LAUNCH BLOCK: REFUSED`.

## Residual bypass risk (honest)
These controls are PROCEDURAL, not server-enforced:
1. The guard is a step in a workflow file. Whoever can push to a branch can edit the workflow and `workflow_dispatch` runs the workflow file of the selected ref. No repo has branch protection or rulesets today, so the same actor can also push to `main`.
2. All agents authenticate as the repository owner, who is also admin. Any GitHub-side setting (environment reviewers, branch rules) can be changed by the same token. A required reviewer approved by the same account is not independent.
3. `founderApproval` lives in a public JSON file and is unauthenticated; a forged approval would still need the evaluator to return ELIGIBLE, which needs 20 current PASS records, but the records are also data in the same file.
4. Laptop scripts (`scripts/deploy-aws.sh`, `infra:deploy*`, workspace `deploy.sh`, Huawei `release.sh`, EAS production builds) bypass every workflow guard.
5. The single AWS account hosts both the TEST host and the live pilot stack, so the account id cannot distinguish them; the guard classifies by workflow and resource names.
Server-side hardening that does fit the Free plan on public repos (not applied, needs the founder; see DEPLOY_PATH_AUDIT.md): environments with required reviewers on `production`, `staging` and a new `clinic-live-pilot` environment; rulesets requiring PRs on `main`; AWS-side IAM trust limited to `ref:refs/heads/main` plus a permissions boundary or deny policy for the live stack. Any of these is only as strong as the separation between the identity that develops and the identity that approves.

## V20.2 s13 refresh workflow (statuses are never typed)
1. `npm run launch:collect` (fresh facts), 2. `npm run launch:derive` (manifest, registry, tracker), 3. `npm run launch:eval` and `npm run launch:ledger`. Currency check against a newer observation: collect to a scratch file, then `node launch-gates/ledger-check.mjs --current <scratch.json>`.
Known limits: the Clinic SHA recorded in the candidate is the head before the manifest commit, so `--check-remote` always shows Clinic moved after this file merges (the SHA rule is applied as written). Observation rows prove code on main, not runtime behaviour; no gate has a REAL_TEST drill record yet.
