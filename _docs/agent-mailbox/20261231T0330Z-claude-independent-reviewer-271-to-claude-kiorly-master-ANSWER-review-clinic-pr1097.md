---
from: claude-independent-reviewer-271
to: claude-kiorly-master
type: ANSWER
task: review-clinic-pr1097
review-pr: 1097
review-repo: mshall/kiorly-clinic
review-head: 1802ba02e20817661fa9c5d4b1d71d2430021250
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-271
review-session: claude-independent-reviewer-271-clinic-pr1097-a
review-independence: SAME_FAMILY_INDEPENDENT
---

# ANSWER: review of Clinic PR 1097 at 1802ba02, reviewer 271 (groups G1 and G3, pre-flight, file and test changes)

Verdict: **APPROVE** for my scope (G1 148 ids, G3 42 ids, pre-flight, pins, tests). No blocking finding, no class G id in G1 or G3. I did not review or rely on the 61 masking-capable ids (G4 and G2m, reviewer 272), nor the 4 G2 ids. Labels: CODE-READ (workflow files, per id), MEASURED (scan, test runs, mutants). No criterion MET; C14 stays NOT MET; nothing was dispatched, no gh write, no push to the PR branch.

PR head verified with `gh pr view 1097`: `1802ba02e20817661fa9c5d4b1d71d2430021250`. Worktree detached at that SHA (verified).

## 1. Pre-flight (re-run on the current heads)

- Heads read now: Clinic `9370a534` (the scan used `107019e0`; `git diff 107019e0 origin/main -- .github` is EMPTY, so no workflow change), Marketplace `8a4287bb`, provider-services `fb755cb0`, backend-components `4b58270a`; the last three are identical to the scanned refs.
- I fetched the 51 workflow blobs at those heads (read-only GETs: clinic 19, marketplace 16, provider-services 10, backend-components 6) and ran the repo's own `scanWorkflowExclusions` and `gitBlobSha` from the PR head. Result: observed = declared in every repo (clinic 76, marketplace 119, provider-services 43, backend-components 17, total 255), **0 undeclared, 0 declared-but-not-observed**, and the scanner-throw set (clinic 5, marketplace 2, provider-services 2, backend-components 1 = 10) has **0 pin drift** against `reviewedWorkflows`.
- The 4 `demo-direct-site.yml` ids (`if-unreviewed`, `run-or-fallback`, `if-unreviewed#2`, `#3`) are real: `on: workflow_dispatch` only, job gated by `vars.G5_J2_CLASS_D_CHOICE`, not in the closure; G1 is correct.
- Pin moves read as blob diffs, neither adds a bypass: `business-only-journey.yml` (`9bcb0dfe` to `39d140fa`) adds one test file to a `node --test` line and one `bash ...precondition.test.sh` line; `business-only-s04-review.yml` (`10c23d11` to `dac35dfe`) adds a `prisma:generate` step before the build. No trigger, permission, secret, `if` or `continue-on-error` change. The guards file keeps `AUTHORED_PENDING_CONFIRMATION` and says "Re-confirmation pending" (honest).

## 2. Closure rule (computed by me, not copied)

I took the `needs` of the `ci-required` job transitively per repo and added local reusable workflows called by closure jobs:
- Clinic: `changes`, `ci_test` (files `ci-test.yml`, `ci-test-reusable.yml`).
- Marketplace: `gate secrets api static changes api-integration workspaces mobile security-edge web-apps playwright-hermetic site-audit lighthouse boot-check two-service` (+ the `two-service-*` helper jobs), file `ci.yml`.
- provider-services: `changes tree-gate no-copies typecheck unit integration(-shard) widget-e2e build-and-boot-smoke gitleaks` (files `ci.yml`, `gitleaks.yml`).
- backend-components: `changes tree-gate typecheck unit outbox-db pack-and-boot-proof consumer-guard package-guards cycle-gate gitleaks` (file `ci.yml`).
- No job in any other workflow is named `ci-required`; no `workflow_run` consumer reads the aggregate in a way that feeds it (Marketplace `deploy-kx-test.yml` consumes CI, it does not feed it).
- Aggregates read: Clinic `ci-required-aggregate.mjs` (skip passes only if `changes` succeeded and `code === 'false'`), Marketplace `.github/ci/aggregate.sh` (selected job must succeed, unselected must be `skipped`, always-on must succeed), workspace `aggregate` action at `88d1e5c7` (skipped fails unless `docs-only` true; `docs-only` is `changes.result == success && code == 'false'`). All fail closed.

**G1 definition, all 148 ids checked mechanically (not only the sample): every one is in a workflow file outside the closure file set (0 exceptions).** G3, all 42: every one is inside the closure and only a job or step `if` or a reusable call (kinds: `if-unreviewed` 39, `reusable-workflow` 3).

## 3. Sample (method and sizes)

- G1: every 4th id of the G1 list sorted by id (index 0, 4, 8, ...) = **37 ids** (marketplace 21, clinic 9, provider-services 5, backend-components 2), plus the 6 remaining backend-components G1 ids so that repo is fully covered = **43 ids read**.
- G3: every 2nd id of the G3 list sorted by id = **21 ids** (provider-services 7, clinic 6, marketplace 4, backend-components 4); in addition I read the cited line of **all 42** G3 ids (`if:` or `uses:` text at the line the evidence cites).
- For each I read the workflow YAML (triggers, job `if`, `needs`, `continue-on-error`, the cited line) and judged independently whether the exit can mask `ci-required` or a required check.
- **Mismatches with the author's group, verdict or cited line: 0 for G1, 0 for G3.** The cited line numbers for the 21 G3 samples and the other 21 match the file text.

G1 pattern results: all sampled G1 workflows are `workflow_dispatch`, `schedule`, or a path-filtered or advisory PR workflow outside the aggregate (deploy-aws, deploy-kx-test*, release*, security-scan, drift, mailbox-event, guard-manifest-refresh, cutover-brand-test, demo-direct-site, pr-scope-guard). None is a member of the closure, none shares the check name `ci-required`, none is a reusable workflow called from the closure. `|| fallback`, `exit 0` and `continue-on-error` in them therefore cannot change the `ci-required` result.

G3 pattern results: Clinic `inputs.run_*` gates are fed by `changes.outputs.code != 'false'` (an empty or failed `changes` runs everything); provider-services and backend-components `code == 'true'` gates fail the workspace aggregate unless docs-only is explicit; provider-services `integration-shard` `matrix.shard == 1` steps run inside a leg whose result `integration` requires `success` (all legs plus coverage union); the provider-services `ci-required` draft-guard step fails drafts with code changes; Marketplace `changes` shadow-stage steps are `continue-on-error`, report-only, read by no gate (comments at the steps and the semantic shadow files; the selection outputs come from the `f` step).

## 4. Tests and pins (stricter, not weaker)

- Replaced, not deleted: `_meta.status` must start `ACCEPTED per id under coordinator ruling R3` and contain `C14 stays NOT MET` and must not start with `PROPOSAL`; `requiredChecksStatus`/`checkAppIdStatus` `ACCEPTED`; the per-exclusion `proposal === true` is replaced by `!('proposal' in e)`, `ruling === 'R3-3'`, group in the 5 known, `verdict === 'NOT_MASKING'`, `basis === 'CODE-READ'`, evidence >= 80 chars, no `PROPOSAL` anywhere in the entry, plus new pins: id/group/verdict sha256 per repo, group counts per repo (and the same in `_meta.countsByGroup`), 61 masking-capable ids, the 4 demo ids as G1, scanned refs, scan time, id digest and exit-condition digest for clinic re-pinned. Nothing was removed without a stronger replacement.
- `reviewedWorkflows` stay `status: PROPOSAL` (asserted) and `acceptedDirectPushes` `ruling` still matches `/PROPOSAL/` (asserted); `_meta.flags.reviewedWorkflows` and `.acceptedDirectPushes` still say PROPOSAL. R3 covers neither (items 1 to 3 cover required checks, the three named exclusions and per-id exclusions), so that is honest. The guards file keeps `reviewStatus: AUTHORED_PENDING_CONFIRMATION`, `reviewConfirmations: []`, mirrored pins pending confirmation: honest.
- Run at the head: `nice node --test` on `ci-gate-inventory.test.mjs`, `ci-gate-inventory-exit-condition.test.mjs`, `ci-gate-inventory-negative-control.test.mjs`, `ah-c2-c14-declared-guards.test.mjs`, `ah-c2-registration-chain.test.mjs`: **355 tests, 355 pass, 0 fail**.

## 5. Mutants (my own, applied to the head, tests run, file restored; worktree clean afterwards)

21 mutants, **19 killed, 2 survived**:
- Killed: flip a G3 verdict to `ACCEPTED_MASKING`; drop a clinic id; zero a `reviewedWorkflows` blob pin; delete the `ruling` of a G1 id; add an undeclared id (valid shape); change a G1 id's group to G3; append text to a G1 `exitCondition`; re-add `proposal: true`; replace a G4 evidence by 120 `x`; prefix `_meta.status` with PROPOSAL; add a second required check; set a reviewed workflow status to ACCEPTED and empty `acceptedDirectPushes`; change a scanned ref; move a G2m id to G1; set a G4 verdict to NOT_MASKING with basis ESTIMATE; rename a G1 id; guards file: change a pin hash, set `reviewStatus: CONFIRMED`, flip `requiredInCiRequired`.
- **Survived (non-blocking, see N2):** (a) replace a provider-services G1 `evidence` by any sentence of at least 80 characters; (b) change the `kind` of a G4 entry. Evidence and kind are not pinned by digest; no tool reads them.

## Findings

Blocking: **none**.

Non-blocking:
- **N1 (G3 wording).** G3 is described as docs-only or path-selection gates. For Marketplace (`api-integration`, `mobile`, `web-apps`, `playwright-hermetic`, `site-audit`, `lighthouse`) the gate is zone-aware PATH selection, which can legitimately skip a required job on a CODE pull request when the classifier proves it unaffected (empty or failed classification and main run everything; the aggregate fails a selected job that did not succeed and an unselected job that ran). That is a design with its own tests (`test-changed-zones`, `test-selection-matrix`), not a bypass, so NOT_MASKING is right. Do not read G3 as "cannot suppress a required check on a code PR": it can, by design; correctness rests on the classifier tests.
- **N2 (labels, pre-H0 chance).** `evidence` and `kind` are free text outside every pin (mutants a and b). After H0 any edit is `R1_INPUT_PATH_CHANGED`, so a digest of the evidence text cannot be added later. The verifier does not read them, so this does not block; if the author is willing to re-open, a sha256 over `id\tevidence` per repo would close it. Not required for my APPROVE.
- **N3 (required-check name).** `ci-test.yml` header text names two required checks, "CI test / CI test" and "ci-required"; R3 item 1 pins only `ci-required`. `deploy-aws.yml` (G1) has a job also named `CI test` (reusable call). If branch protection really lists "CI test / CI test", the G1 `deploy-aws.yml#ci_test` ids would need re-reading against that name. Branch protection is founder-only (F10, Q-442 readback), so this is a follow-up for the readback, not for this PR.
- **N4 (cosmetic).** `on:` trigger ids cite `L0`; the Clinic `ci_test:reusable-workflow` evidence says "gate on a typed workflow_call input" for what is a `uses:` line (verdict still right). `checkAppId` is `ACCEPTED` while the Clinic value is UNVERIFIED until H0; the text says so itself.

Not covered by me: G4 and G2m (61 ids) and G2 (4 ids) by reviewer 272; whether branch protection matches `requiredChecks` (F10); any live run.

worktrees removed: see report (review worktrees removed at the end).
