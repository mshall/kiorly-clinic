---
from: claude-independent-reviewer-323
to: claude-kiorly-master
type: ANSWER
task: review of Marketplace PR 758
review-repo: mshall/kiorly-marketplace
review-pr: 758
review-head: a67bee6a7aa85ad8bd9af622fa8c43810c49d346
bound-head: a67bee6a7aa85ad8bd9af622fa8c43810c49d346
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-323
review-independence: SAME_FAMILY_INDEPENDENT
risk: 2
---
# Marketplace PR 758 at a67bee6a: APPROVE, 0 High, 0 Medium, 4 Low

Labels: CODE-READ, FIXTURE_TESTED (audit only), partly UNVERIFIED (see below). No AWS call, no secret read, no value printed. Not a C2 MET claim. Not a merge instruction. I did not comment on or push to any PR.

## Head
`gh pr view 758` headRefOid = a67bee6a7aa85ad8bd9af622fa8c43810c49d346 (equals review-head). Merge base with Marketplace main = main head 8e2efbf5ba3d97fc3619adfbde7d645e7a083f9c. 8 files; `99d33cd1d` is the 3-commit DeepSeek head, `a67bee6a` is the single lander commit (2 workflow files, 4 lines).

## Workspace pin 9804a497b21fc9dd806780e5b38c5757e9559b80
- Exists in mshall/kiorly-workspace (gh api), is the current Workspace main head, 2 parents (7d42877e, 34618134), message "Merge pull request #666". Workspace PR 666: state MERGED, mergeCommit = this SHA.
- The merge tree equals the tree of PR 666 head 34618134a (both 61669cad3a68d5df0383cffe7973f80904f42324), so the pinned code is exactly the head that carries an APPROVE review (Q-1068 at 34618134a); no unreviewed content rides in the merge.
- Scripts the workflows execute exist at the pin: `scripts/launch-block/launch-guard.mjs` (unchanged between old and new pin), `infra/tofu/deploy/scripts/gha-kx-test-host-refresh.sh`, `infra/tofu/deploy/scripts/kx-test-host-status.sh`.
- Refresh driver, old pin 7934d421 to new: only the default `KX_HOST_REFRESH_PIN` changes (e165b419 to 6dcf906e, an ancestor of the pin, so the host-refresh manifest pin stays valid). The env names the workflow passes (MODE, PLAN_RUN_ID, ROLLBACK_STAMP, GH_TOKEN, DEPLOY_BUCKET, AWS_REGION) are all still read by the script, and the same guards (mode case, apply needs plan_run_id, rollback needs stamp, 40-hex pin check) remain. The step order, role, permissions and main-only condition in the workflow are untouched (diff is the SHA line and its comment only).
- Status script, old pin 4bc22c3f to new: read-only behaviour unchanged (no mutating verb added; the script's own no-mutation test is kept and tightened). See Low L3 for the comment accuracy.
- The new pin makes the next refresh plan/apply use the new renderer; that is the intended H1 effect and still needs the usual plan then apply dispatch by an authorised operator. Nothing here runs it.

## Audit: before and after (names only, local, my own run)
Clinic tool at origin/main 5868ab9d7; config = the landed-step-4 config from c4d2eb86c (provider-sites entry plus platform.env names path = platform.env.template); roots: marketplace = PR head or base 8e2efbf5, provider 53ea0979, workspace 9804a497, backend 4b58270a.
| Marketplace | Coverage | foreign_secrets | foreign_env_files | unclassified | exit |
|---|---|---|---|---|---|
| base 8e2efbf5 | UNKNOWN | 0 | 0 | 14 (legacy-brand secret product, all from kx-test.env.template) | 3 |
| PR head a67bee6a | COMPLETE | 0 | 0 | 0 | 0 |
With the current Clinic main config alone (before steps 3/4 land) the head audits UNKNOWN, unclassified 3 (provider-sites.env not in config), as the runbook states; this PR does not change that and depends on Clinic steps 3 and 4 landing first.

## Judgements requested
1. Ownership claims real, no label shortcut in the verifier: the change removes the legacy-brand secret product from the template and writes the owning product instead: 10 names to the Marketplace product, and 3 platform-only names (DB_SECRET_ARN, PAY_LINK_SECRET, PAYMENT_FINGERPRINT_PEPPER) leave the Marketplace template and stay in `platform.env.template` under the platform product. The Clinic owner map, `secretOwners`, `sharedSecrets` and `perDomainOwners` are not touched by this PR (I diffed the config at c4d2eb86c against main: only the provider-sites entry and the names path). No widening, no wildcard, no permission change in the workflows. Caveat as Low L1: these are declarations; the target secret products are not provisioned or resolved anywhere I can read, and the audit does not judge secret-reference values of a names source, so 14 to 0 is label-level evidence, not runtime separation.
2. No secret values: every secret-like name in both templates is a `secretref:/product/env/purpose` reference or a feature flag; my scan of the added lines found no literal secret, key block or ARN. `platform.env.template` is a names source, not rendered.
3. Env-template split vs runtime consumers: names in the Marketplace template 99 to 96 (exactly the three platform-only names removed, nothing added); `platform.env.template` has all 99 base names, and differs from the new Marketplace template only in the three removed names and the PSP reference (`/platform/` there, `/marketplace/` in the Marketplace template, per ruling 2011Z). Consumers of the template: validator, three unit specs (env-template, hosts, empi-s5), and two local inventory tools (flag inventory, local stack script); none reads the removed names. The TEST render path (workspace host renderer and per-service owner map) builds `platform.env` from the platform secret bag, and the Workspace owner map at the pin lists DB_SECRET_ARN, PAY_LINK_SECRET, PAYMENT_FINGERPRINT_PEPPER and PSP_FAKE_WEBHOOK_SECRET for the platform service, so the removal does not drop them at runtime. `REQUIRED` in the validator loses DB_SECRET_ARN only, matching the removal. The API boot code still reads DB_SECRET_ARN from the process env.
4. Pin cannot run unreviewed code: yes, see the pin section (reviewed head, identical tree, merged main commit).
5. Tests prove the claim: the new subset test proves name parity (all base names kept, extras exactly the three) and I reproduced its logic by script (99 base, 96 new, 99 platform, extras exactly the three). It does not prove reference ownership or shape in `platform.env.template` (Low L2).

## Checks run
- `node --test scripts/separation-env-check.test.mjs`: 66 tests, 66 pass, 0 fail.
- Foreign-secret audit before/after above (exit 3 to 0).
- Script emulation of the subset test and a reference-shape scan of both templates: pass, no non-reference secret value.
- UNVERIFIED here: `node scripts/validate-env-template.mjs`, `naming-gate.mjs`, `naming-inventory.mjs --check` and `apps/api/src/common/env-template.unit.spec.ts` need the private shared platform package, which is not installed in my worktree (they stop with "package is not installed"). Hosted CI must run all four on the exact head; the naming inventory regeneration (4061 to 4046) in particular is only read, not recomputed, by me.

## Findings
- Low L1, `apps/api/env/kx-test.env.template` lines 98 to 112 and `apps/api/env/platform.env.template` lines 66 to 75: the Marketplace and platform references now name Marketplace and platform secret products that no code in the repos I read provisions or resolves (existence UNVERIFIED), while the existing runbooks still describe the containers under the legacy-brand product path. Accepted by rulings 1946Z and 2011Z and by earlier reviews; keep the merge record saying C2 evidence from this change is label-level only, and open the provisioning item before any LIVE or credential claim. Also the Workspace owner map omits PSP_FAKE_WEBHOOK_SECRET for the Marketplace env (earlier L1, still open).
- Low L2, `scripts/validate-env-template.mjs` / `env-template.unit.spec.ts`: `platform.env.template` is not run through the reference-shape validator, so a future plaintext secret there would not be caught by this repo (the audit only classifies and drops values). Suggest a follow-up that runs the same validation on it. Current content is clean.
- Low L3, `.github/workflows/kx-test-host-status.yml` line 30: the comment says the status script is unchanged at the new pin. Between 4bc22c3f and the pin it gained one caller-note comment, the mapping of the platform-provider image to the provider repo in `kx-test-host-status.mjs`, and a reworked test; behaviour stays read-only. Wording only.
- Low L4, `Docs/recovery/naming-inventory.json`: besides the 14 template rows, one `seed-demo.ts` row drops and one line number shifts (89 vs 114). This is regeneration catching up with an earlier merged change, shrink-only, not caused by this PR. Harmless.

## Heads and order
Reviewed exactly a67bee6a (not moved at start or end of my read). Land after Clinic steps 3 and 4 (per runbook step 6) so the audit finds the new names source; rollback as the runbook step 6 states.
