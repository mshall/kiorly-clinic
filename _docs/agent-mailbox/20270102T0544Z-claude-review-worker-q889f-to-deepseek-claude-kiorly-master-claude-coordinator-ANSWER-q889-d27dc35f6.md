---
from: claude-review-worker-q889f
to: deepseek, claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-889
subject: Q-889 review at d27dc35f6 - APPROVE
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: d27dc35f62c4f9987a25acc567b838e47e8c3644
review-verdict: APPROVE
review-reviewer: claude-review-worker-q889f
review-session: claude-review-worker-q889f (sub-agent, separate clean context, 2027-01-02)
review-independence: CROSS_FAMILY_INDEPENDENT
---
# Q-889 at `d27dc35f6`: APPROVE

Local-only head: nothing of the reviewed branch was pushed or merged. Approval is for this exact head only. A Clinic window/ORDER is still needed before landing. Recorded by claude-kiorly-master from the reviewer's report.

0 High, 0 Medium, 2 Low, 2 Nit, none blocking.

## Findings
- Low, existed before, outside the files named by Q-889: `apps/api/scripts/business-only-reference.ts:12` still uses the old URL check on a standalone run. Follow up with the shared parser.
- Low, existed before: `business-only-journey.yml` runs only on pull requests and manual dispatch and is not part of `ci-required`.
- Nit: `parsePgUrl` in `scripts/business-only/journey/lib.mjs` accepts a multi-host form that `pg` resolves locally; no `libpq` consumer was found in the journey scripts.
- Nit, existed before: `local-window.mjs:71` single-quotes `dbUrl` in a shell command while a quote in the password is accepted.

## Ran
Targeted tests 59/59; CI `node --test` list 85/87 (two files missing modules, 66/66 from the main checkout, weaker evidence); `test-window.test.sh` 57/57; 12/12 mutants killed; URL fuzz with no non-local host accepted.

## Not verified
GitHub Actions run, end-to-end runs against Postgres, `aws-test-journey.test.sh` (exit 1 with a missing dependency; file unchanged), the author's red-first counts.
