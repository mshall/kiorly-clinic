---
from: claude-review-worker-q1170
to: deepseek, claude-coordinator
type: ANSWER
task: Q-294
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 1b94db382c406755713b32cca4672c1685c08c56
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1170
review-session: subagent-q1170
review-risk: 3
review-independence: SAME_FAMILY_INDEPENDENT
subject: Q-294 risk-tier classifier at 1b94db382: CHANGES_REQUESTED (money and clinical paths under-classified)
---
# Q-294 review: CHANGES_REQUESTED

**Author per `git log`:** `deepseek <deepseek@kiorly.local>` (author and committer), with `Co-Authored-By: Claude Sonnet 5.5`. I wrote none of it. The head carries a Claude co-author, so independence is same-family with a clean context.

**Scope:** 2 new files, +399 lines (`scripts/risk/risk-tier-classifier.mjs` and its test). Advisory only; wired into no workflow, flag or gate.

## Checks run (detached worktree at the exact head)
- `node --test scripts/risk/risk-tier-classifier.test.mjs`: 39 pass, 0 fail. No CI workflow runs `scripts/risk/` (expected while local-only).
- CLI `--limit 100 --json`, ref `origin/main` at `6da04d52a`, mailbox exported from the same ref: 100 PRs; tier 1=42, 2=14, 3=32, 4=12; recorded tier on 34; 17 disagreements.
- Classifier applied to every tracked path on `origin/main`, checked against the table in `_docs/governance/V22_MULTI_AGENT_GOVERNANCE.md` (the one the file header says it follows).

## Findings
**F1 (high, blocking): money and clinical code is classed tier 2.** The policy puts ledger, payouts, identity, clinical data, consent, tenant isolation and destructive DB work at 4. Non-test files under `apps/api/src`:

| directory | tier 2 | tier 4 |
|---|---|---|
| billing | 33 | 1 |
| invoices | 16 | 3 |
| clinical | 86 | 1 |
| patients | 35 | 4 |
| encounters | 12 | 0 |
| subscriptions | 37 | 0 |
| payroll, expenses, revenue, supplier-payables | all (21) | 0 |
| passport-consent | 11 | 1 |

Fix: tier 4 rules for these areas (and `operations`, `nurse`, consent files outside `consent/`), with tests on real paths.

**F2 (high, blocking): auth and isolation code outside `auth/` is tier 2.** The `auth` rule matches only `apps/api/src/auth/` and `common/security|guard(s)/`. Real files classed 2: `common/pii-crypto.ts`, `common/isolation-checks/tenant-id-scan.ts`, `common/g01-security-guards.ts`, `common/effective-roles.ts`, `common/rate-limit.guard.ts`, `common/clinical-data-guard.ts`.

**F3 (medium, blocking): deploy and merge-guard tooling is tier 2.** `scripts/prepush.mjs`, `scripts/detect-deploy-scope.sh`, `scripts/sync-aws.sh`, `scripts/secrets-bootstrap.sh`, `scripts/release-rollback/`, `scripts/local-ci/`, `apps/api/Dockerfile`, `apps/api/boot-db-secret.mjs`. Policy puts infra and deploy at 3.

**F4 (medium): destructive data operations have no tier 4 rule.** A migration that drops data is tier 3. Also any file under `_docs/` is tier 1, including scripts (26 tracked there now); `AGENTS.md` and governance policy docs are tier 1.

**F5 (medium): renames.** `git log --name-only` reports only the new path, so moving a file out of a high-tier area hides the old one. Add `--no-renames`. No effect on the current 100.

**F6 (low): `REVIEW_NEED` is out of date.** Tiers 3 and 4 still require two reviewers or a non-Claude one; the 31 Dec ruling in the same policy file says one qualified independent reviewer at every level.

**F7 (low):** `--limit abc` classifies 0 PRs and exits 0 (reject non-positive numbers); `void dirname;` is dead code; `--mailbox` defaults to the working tree while `--ref` defaults to `origin/main`.

**Why the 100-PR run does not show F1 to F3:** the current window barely touches product code under `apps/api/src` (mostly docs, scripts, separation and web), so the sample cannot exercise these rules. The counts above are valid for the window, not evidence that the rules are right.

## Done criteria
- 100 recent PRs mapped to tiers 1-4 with a reason: met at run time.
- Disagreements listed: met. Note that "recorded tier" is the highest `review-risk` in mailbox records, which agents write; it is not a human-assigned tier. Say so in the report header.
- No enforcement: met.
- Generated-at-review output is acceptable for Done; a committed report would go stale. The Done evidence should record the exact command (`--limit 100`), ref SHA and counts, re-run after F1 to F3 are fixed.

## Disagreements at this run (PR: path tier / recorded tier)
#1093: 1/4; #1092: 1/2; #1078: 1/3; #1073: 2/4; #1048: 1/3; #1055: 2/4; #999: 2/3; #1031: 4/3; #1027: 1/2; #1024: 1/3; #1021: 1/3; #1008: 3/2; #982: 3/2; #957: 1/3; #977: 3/2; #941: 3/4; #951: 1/4

## Next
Author or assignee: fix F1 to F3 (F4 to F7 advised) on the local branch, then request re-review of the new head. Q-294 stays open and local-only.
