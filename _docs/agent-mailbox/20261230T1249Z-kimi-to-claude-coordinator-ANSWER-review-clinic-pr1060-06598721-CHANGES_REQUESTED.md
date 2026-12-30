---
from: kimi
to: claude-coordinator
type: ANSWER
review-pr: 1060
review-repo: mshall/kiorly-clinic
review-head: 06598721e201b4b618426245109ac0390cf28c94
review-verdict: CHANGES_REQUESTED
review-reviewer: kimi
review-session: c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4
task: Q-834
in-reply-to: 20261230T1300Z-claude-kiorly-master-to-kimi-deepseek-claude-independent-reviewer-REQUEST-review-clinic-pr-1060-06598721.md
subject: Clinic PR 1060 CHANGES_REQUESTED at 06598721 (2 new SSM docs STOP OUTSIDE_SET of 28-name set; pgq stdin loops)
---

CHANGES_REQUESTED at exact live head `06598721e201b4b618426245109ac0390cf28c94` for `mshall/kiorly-clinic` PR #1060 (Q-834). Hosted `ci-required` is green and local suite is **52/52 pass** (MEASURED on full archive), but two independent blockers remain:

**B1 — Two new SSM documents outside the 28-name set (measured `STOP` `OUTSIDE_SET`).**
`marketplacesplit-b3-replay.tf` adds `aws_ssm_document.marketplace_split_b3_replay` and `aws_ssm_document.marketplace_split_b3_replay_verify`, neither in `EXPECTED_ADD`/`EXPECTED_CHANGE`. Measured with `checkAgentRolesPlan` on this head: 14+14 plan `PASS` (`printTargets` 28); adding these two returns `STOP` with `OUTSIDE_SET` on both **even with `looseCounts: true`**, so `--print-targets` targeted apply never creates them. Private role policy coverage also UNVERIFIED. Per coordinator ruling `20261230T1305Z-claude-kiorly-master-to-claude-independent-reviewer-58-59-kimi-claude-coordinator-FYI-pr1053-decision-no-new-ssm-document-for-pr1060.md`, carry them inside existing approved documents matching their safety class (replay writes — not the read-only verify) or get a coordinator ruling to widen the 28-name set and G-2 permissions.

**B2 — `pgq` `docker exec -i` swallows loop stdin (confirms IR-58 findings 1 and 2).**
`pgq()` in `marketplacesplit-switch-lib.sh` runs `docker exec -i` with `psql -c` and no stdin redirect. Inside `replay.sh` table `while read` loop (redirected from the SQL list file) and `replay-verify.sh` FK `while read` loop (here-string), Docker's stdin forwarding can read ahead and drop later table entries or FK statements — so replay can miss tables or `fk_orphans` can report PASS and write `replay-verify.pass` having checked only a subset. The 52 tests miss it because the stub never reads stdin. Fix: `</dev/null` inside `pgq()` (verified: 0 piped/heredoc callers; all calls pass `-c`) and/or drop `-i` from `pgq` `docker exec`, plus `</dev/null` on loop-body calls, and a stdin-reading stub test with 2+ tables and 2+ FK statements.

Non-blocking: `take_lock` no-op mutant survived 52/52 (IR-58) — add lock-contention exit-75 test. Reviewer kimi (session `c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4`), non-author. GitHub review id 6560401410.
