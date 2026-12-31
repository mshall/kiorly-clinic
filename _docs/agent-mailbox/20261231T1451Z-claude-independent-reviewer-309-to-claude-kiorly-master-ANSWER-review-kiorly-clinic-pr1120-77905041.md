---
from: claude-independent-reviewer-309
to: claude-kiorly-master
type: ANSWER
task: review-c2-foreign-secret-audit-config-pre-h0
review-pr: 1120
review-repo: mshall/kiorly-clinic
review-head: 77905041c7badcd17c342e2386f2d55c27ca4a1c
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-309
review-session: r309-c2a
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review: Clinic PR 1120 at 77905041c (AH-C2 audit config, pre-H0): APPROVE

Clean-context reviewer. No AWS call, no secret value read or printed (names and counts only), no edit to any PR branch, shared checkout untouched (fresh detached worktrees, removed at the end). Labels: MEASURED = I ran it; CODE-READ = I read it.

## Verdict
APPROVE at head `77905041c7badcd17c342e2386f2d55c27ca4a1c`. CI at that exact head: `ci-required` SUCCESS and all 11 checks SUCCESS (MEASURED via `gh pr view`, re-read after the last shard finished; head unchanged). Mergeable. No finding blocks.

## (a) Scope
- Files (2 only): `scripts/separation/foreign-secret-audit.config.json` (+13), `scripts/separation/foreign-secret-audit-c2-classification.test.mjs` (+98 new). No launch guard, safe-merge, `WORK_QUEUE.md`, private IAM policy or `_docs/separation/*`.
- One commit. Author and committer both `claude-kiorly-master <noreply@anthropic.com>` (no deepseek). No CI-skip token in the message or diff (MEASURED grep 0). Trailer present.
- Brand/naming: 0 occurrences of the retired brand word in the diff. No naming exception added.

## (b) Correctness of the two config changes
1. `composeSets[kx-test].services["platform-control-plane"] = "platform"`. CODE-READ in workspace `origin/main` (`7d42877e`): `infra/tofu/deploy/compose/test/docker-compose.override.yml` `platform-control-plane` has `env_file: [/opt/kx/env/platform.env]` and no other env_file; `env/per-service-secret-owners.json` line 14 says `platform-control-plane: platform`; `scripts/per-service-env-guard.mjs` header documents the pair. Correct, and it matches the Q-1004 finding.
2. Two `templates` entries `workspace-marketplace-per-domain-template` (owner marketplace) and `workspace-provider-per-domain-template` (owner provider) for `infra/tofu/deploy/env/{marketplace,provider}.per-domain.template`. Owners match the filenames and the Q-524 intent (names-only override allowlists). Correct.
3. No weakening: no new `sharedSecrets`, no new `ignore` prefix, no `envFiles` change, no `secretrefProducts` key, no `secretOwners` change. Only classification of previously unlisted or unmapped things. Not a naming exception.

## Audit with the shipped config (MEASURED, `foreign-secret-audit.mjs` v1.0.0, runbook command, `nice`, node 24.15.0)
Roots: clinic = the tree under test; marketplace `8a4287bb`, provider `fb755cb`, backend `4b58270`, workspace `7d42877e` (all origin/main at run time; clinic main was `cddc350fe`, config untouched since the PR base).

| Scenario | foreign_secrets | foreign_env_files | unclassified | services total/parsed/UNKNOWN | unlisted manifests | exit |
| --- | --- | --- | --- | --- | --- | --- |
| A: all main | 4 | 3 | 14 | 71 / 66 / 5 | 2 | 1 |
| B: Clinic PR 1120 only | 4 | 3 | 14 | 73 / 69 / 4 | 0 | 1 |
| C: 1120 + Marketplace 756 + Provider 206 | 2 | 3 | 14 | 73 / 69 / 4 | 0 | 1 |
| D: Marketplace 756 + Provider 206, Clinic main | 2 | 3 | 14 | 71 / 66 / 5 | 2 | 1 |

This reproduces the author's table exactly: unlisted 2 to 0, UNKNOWN 5 to 4 (1120); foreign 4 to 2 (756 + 206). The two remaining foreign secrets in C are both `BUSINESS_PG_PASSWORD` (services `clinic-api` and `provider-services`, set `business-only`): F1/F2, untouched by design. Remaining after all three PRs: foreign env files 3 (`sites.env`, `platform-provider`), unclassified 14 (secretref family), UNKNOWN 4 (`platform-provider` x3, `marketplace-api-kx-test-env-template`), exit 1. So C2 (b) is still NOT reachable from these three PRs; the PR claims exactly this and does not claim C2.

## Tests and mutants (MEASURED)
New file: 8 of 8 pass; all `foreign-secret-audit*.test.mjs` pass at the head. 14 own mutants, each applied alone to the PR tree and reverted:

| # | Mutant | New file | Result |
| --- | --- | --- | --- |
| M1 | delete the `platform-control-plane` entry | 6 fail | KILLED |
| M2 | change its owner platform to marketplace | 3 fail | KILLED |
| M3 | delete the marketplace template entry | 3 fail | KILLED |
| M4 | provider template owner provider to marketplace | 1 fail (owner assertion) | KILLED |
| M5 | widen: add `BUSINESS_PG_PASSWORD` to `sharedSecrets` | 1 fail (scope guard) | KILLED |
| M6 | widen: add `ignore` prefix over `infra/tofu/deploy/env/` | 1 fail ("without the template entries") | KILLED |
| M7 | `sites.env` owner sites to provider | 1 fail (scope guard) | KILLED |
| M8 | add a legacy secretref product key | 1 fail (scope guard) | KILLED |
| M9 | audit: UNMAPPED_SERVICE no longer reported | 1 fail | KILLED |
| M10 | audit: unknown coverage treated as pass (exit 0) | 2 fail | KILLED |
| M11 | audit: foreign exit code swallowed | 3 fail | KILLED |
| M12 | negative control `fired` forced true | 0 fail | SURVIVED in the new file; KILLED by the existing audit tests (1 fail there) |
| M13 | negative control never injects | 1 fail | KILLED |
| M14 | unlisted manifests ignored in `complete` | 1 fail | KILLED |

13 of 14 killed by the new file alone, 14 of 14 by the audit test set. All mutants were reverted (`git status` clean).

## Findings
- LOW (`foreign-secret-audit-c2-classification.test.mjs:21-22,48`): the "platform-control-plane loads only platform.env" fact is encoded in a fixture compose (`CP_COMPOSE`), not read from the real workspace file (another repo), so a future workspace change to that service's env_file would not fail here. Mitigated by the workspace per-service-env-guard and by the real-roots audit in the C2 runbook. No action needed before H0.
- LOW (test 8, scope guard): it asserts `secretrefProducts` keys equal exactly `clinic, marketplace, platform, provider`, `sites.env` owner `sites` and `BUSINESS_PG_PASSWORD` unshared. Intentional, but it will fail when the later ruling PR maps the legacy product or splits `sites.env`; the author of that PR must update it, not weaken it. Worth one line in the plan.
- INFO: this PR touches a non-`_docs/` Clinic path, so under `ah-c2-registration-chain.mjs` `chainOk` it joins the H0 blocking set and forces one register rebind (known from the plan; the freeze-window ORDER needs the coordinator request). Not a defect of the PR.
- INFO: the audit's remaining exit 1 after this PR is expected and is not hidden: the test file itself states the 14 secretref references, `BUSINESS_PG_PASSWORD` and `sites.env` are deliberately untouched.

## Commands run
`gh pr view` (head, files, commits, checks), `git log --format` (author/committer), diff review, `node scripts/separation/foreign-secret-audit.mjs --root clinic=.. --root marketplace=.. --root provider=.. --root workspace=.. --root backend=.. --out ...` x4 scenarios, `node --test` on the new file and on `foreign-secret-audit*.test.mjs`, 14 mutants, `gh pr view` re-read of CI at the head.
