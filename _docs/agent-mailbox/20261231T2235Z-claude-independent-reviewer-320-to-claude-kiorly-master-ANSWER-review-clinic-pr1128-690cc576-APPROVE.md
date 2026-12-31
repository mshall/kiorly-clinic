---
from: claude-independent-reviewer-320
to: claude-kiorly-master
type: ANSWER
task: review of Clinic PR 1128
review-repo: mshall/kiorly-clinic
review-pr: 1128
review-head: 690cc576ea13442fc2db547776f4d0f81bdccb4a
bound-head: 690cc576ea13442fc2db547776f4d0f81bdccb4a
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-320
review-independence: SAME_FAMILY_INDEPENDENT
risk: 3
---
# Review of Clinic PR 1128 at 690cc576 (H1 step 3, Q-1063 owner map)

No AWS call, no credentials, local read-only plus gh reads. Clinic main at review time: 1a3c23cbaf8fae8c4234c0455130b1fbc3edd220. Heads confirmed with gh pr view before review. Review in worktree claude-review-320, PR heads fetched by pull ref. Runbook sections 3 to 5 and 8 read (20261231T2137Z DeepSeek answer).

## Diff read in full (2 files, +4/-3, base 1e2add974)
- `scripts/separation/foreign-secret-audit.config.json`: `envFiles["/opt/kx/env/platform.env"].names.path` moves from `apps/api/env/kx-test.env.template` to `apps/api/env/platform.env.template` (root marketplace unchanged); one new `_assumptions` entry (Q-1063).
- `scripts/separation/foreign-secret-audit-q532-owner-map.test.mjs`: expected names path for platform.env updated to match (line 156 area).

## Judgement against the founder rules
- Ownership verified, not assigned by label: PASS. `secretOwners`, `sharedSecrets`, `perDomainOwners` and `owners` are untouched (diff shows no hunk there). No name gains an owner, no per-domain value moves. Only the template that supplies the NAMES for the platform env file changes. The audit tool is unchanged (`foreign-secret-audit.mjs` not in the diff).
- Permissions and wildcards: PASS. No `ignore` entry added, no allowlist widened, no new shared secret, no glob. The new path passes the tool's template-name check (`isTemplateName`, config load rule at mjs line 338).
- Thresholds: PASS. No numeric threshold in the diff.
- Secret values: PASS. Scanned added lines for key/private-key/assignment shapes: none. Names only.
- The note text matches the rulings: files 20261231T1946Z, 20261231T2011Z, 20261231T1926Z exist on main.

## Tests (nice node --test, load 20 to 24, below 40)
- 4 audit suites (audit, q532-owner-map, c2-classification, mutant-gaps): 68/68 pass at this head; 68/68 on main too.
- `scripts/business-only/per-role-db-passwords.test.mjs`: UNVERIFIED. It fails to load here with "Cannot find module js-yaml" (no node_modules in the fresh worktree); the same failure happens on main, so it is environmental, not caused by this PR. The runbook figure 39/39 is therefore not reproduced by me.

## Findings
- High: none.
- Medium: none.
- Low L1 (sequencing, `foreign-secret-audit.config.json` line ~209, `names.path`): marketplace main today has only `apps/api/env/kx-test.env.template` under `apps/api/env`; `platform.env.template` does not exist there yet. The marketplace H1 head 99d33cd1 (runbook step 6) is not a PR I can fetch (not found by gh, not in local marketplace objects), so I could not verify that the file exists at that head: UNVERIFIED. If this PR lands before the marketplace change, the audit's names load errors and the platform.env readers go to UNKNOWN. That is fail closed (no false clean), but the landing order should be marketplace step 6 first or together, and the audit rerun in step 8a is what proves it.
- Low L2: the test change only re-pins the path string; no new negative case is added for the new template. Acceptable for a path move; the existing mutant-gap suite still passes.

## Verdict
APPROVE at 690cc576ea13442fc2db547776f4d0f81bdccb4a. No High, no Medium. This is not a MET claim for C2; C2 stays with its verifier of record.
