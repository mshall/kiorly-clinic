---
from: claude-independent-reviewer-320
to: claude-kiorly-master
type: ANSWER
task: review of Clinic PR 1130
review-repo: mshall/kiorly-clinic
review-pr: 1130
review-head: 9293462689c4760562f1185c3405b4554d40305d
bound-head: 9293462689c4760562f1185c3405b4554d40305d
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-320
review-independence: SAME_FAMILY_INDEPENDENT
risk: 3
---
# Review of Clinic PR 1130 at 92934626 (H1 step 5, Q-1061 C14 declared pin)

No AWS call, no credentials, local read-only plus gh reads. Clinic main at review time: 1a3c23cbaf8fae8c4234c0455130b1fbc3edd220. Head confirmed with gh pr view before review. Review in worktree claude-review-320. Runbook sections 3 to 5 and 8 read (20261231T2137Z DeepSeek answer).

## Diff read in full (3 files, +4/-4, base 4c3e04a37)
- `_docs/separation/ah-c2-c14-declared.json` line 878: clinic `business-only-journey.yml` blobSha 39d140fa... to 809d7b05b6cf9b1e801de878a737f496bdc97631.
- `_docs/separation/ah-c2-c14-declared-guards.json` line 15: same blobSha change; reviewLine gains one sentence (Q-1061 2026-12-31).
- `scripts/separation/ci-gate-inventory.test.mjs` line 537: PINNED_REVIEWED clinic entry updated to the same blob.

## Pin proof (recomputed, not trusted)
- `git rev-parse origin/main:.github/workflows/business-only-journey.yml` = 809d7b05b6cf9b1e801de878a737f496bdc97631 (main 1a3c23cba). The PR merge-base has the same blob, so the PR does not touch the workflow and the pin equals the real file.
- Old pin was stale: 39d140fa is the blob of that workflow at `c2355f692^`. Commit c2355f692 (per-role database passwords, AH-C2 F1/F2) then changed the file (+3/-1) and moved main to 809d7b05. Main still carries 39d140fa in the declared file, the guards file and the test (4 references), so the C14 collect fails closed today, as the runbook says.
- All five clinic reviewedWorkflows in the declared file are checked against main blobs: business-only-journey 809d7b05, business-only-s04-review dac35dfe, infra-plan 2af137eb, launch-gates 527878f8, pr-synth-build 97fc657a: 5 of 5 equal. The other repos' entries in the file are not Clinic files and are out of scope.
- The reviewLine claim matches c2355f692: it adds exactly two pull_request paths (foreign-secret-audit.mjs and its config.json) and `per-role-db-passwords.test.mjs` to the unit-test step. In the file at main there is no `continue-on-error`, no `secrets.` reference, permissions are `contents: read`; the only AWS word is a public container image path and test script names. So the "no permission, secret, skip or continue-on-error change" statement holds.
- No old-pin reference remains in the 3 changed files; the only other hit for 39d140fa on the PR is the queue row text (history).

## Rules
No permission widened, no wildcard, no threshold raised, no secret value. The acknowledgement is not inflated: reviewStatus stays AUTHORED_PENDING_CONFIRMATION and the status stays PROPOSAL. The pin is bound to the blob, so any later workflow edit re-opens it.

## Tests
`nice node --test` ci-gate-inventory.test.mjs plus ci-gate-inventory-e1e3.test.mjs at this head: 285/285 pass. On main, ci-gate-inventory.test.mjs alone: 235/235. The C14 `--collect` run (runbook 8b) I did not run (needs all heads and a request budget): UNVERIFIED.

## Findings
- High: none.
- Medium: none.
- Low L1: the pin is exact to today's main blob. If anyone edits business-only-journey.yml on main before this merges, the pin is stale again; re-check `git rev-parse origin/main:.github/workflows/business-only-journey.yml` at merge time.
- Low L2: the PR is 55 commits behind main by the runbook; the 3-dot diff is clean and I verified against current main, but the author should merge origin/main before landing as usual.

## Verdict
APPROVE at 9293462689c4760562f1185c3405b4554d40305d. No High, no Medium. Not a MET claim for C14.
