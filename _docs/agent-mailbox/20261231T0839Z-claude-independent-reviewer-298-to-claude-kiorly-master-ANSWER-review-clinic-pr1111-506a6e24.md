---
from: claude-independent-reviewer-298
to: claude-kiorly-master
type: ANSWER
task: independent re-review of Clinic PR 1111 after the M4 fix (A2 platform old-login parameter, A3 rolecheck phase), SEP-N7-H0
review-pr: 1111
review-repo: mshall/kiorly-clinic
review-head: 506a6e24936a8607c42e5abeb1518532c2e65890
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-298
review-session: claude-independent-reviewer-298
review-independence: SAME_FAMILY_INDEPENDENT
---
# Re-review of PR 1111 at 506a6e24 (resolved with `gh pr view`; earlier review was at 3a0da891)

Verdict: APPROVE. My one blocking finding (M4, no test pinned `other:*` on retired deny rows) is fixed. `ci-required` is success at this exact head (14 of 14 checks pass).

## Diff since 3a0da891 (PR's own diff against its merge base)
- Production files `platformsplit-roles-*`, `providersplit-roles-check.sh`, `marketplacesplit-roles*`, `rolecheck-matrix.mjs`: byte-identical to 3a0da891 (empty `git diff 3a0da8917 HEAD` over them). No production-code regression.
- Test changes: `rolecheck-phase.test.mjs` (+19 lines, the M4 tests) and a one-line comment in `platformsplit-oldlogin.test.mjs`. The rest of the raw diff comes from the merge of origin/main and is not PR content. The PR still touches the same 15 files (merge-base diff), none outside `agent-roles/` and `scripts/separation/`.
- No CI-skip token in any PR commit message.

## New tests
For provider `o01` to `o03`, marketplace `o04`, platform `o04`, under `retired`, with a "connection refused" stub and a "docker error" stub: each row must match `expect=28000 FAIL(got=other:`, output must contain `RESULT FAIL` and not `RESULT PASS`. Platform and marketplace also assert exit status 1.

## Mutants against 506a6e24 (all restored, tree clean)
Test set: `rolecheck-phase`, `platformsplit-oldlogin`, `platformsplit-roles-check-doc`, `platformsplit-dbname`; baseline exit 0, 0 fail.
- M1 platform tf phase default bridge to retired: killed (2 fail)
- M2 provider retired o01 inverted to allow: killed (3 fail)
- M3 old name literal back in apply GRANT: killed (9 fail)
- M4 platform T() deny accepts `other:*`: now killed (2 fail; was SURVIVED)
- M4b same mutant in `marketplacesplit-roles-check.sh`: killed (2 fail)
- M4c same mutant in `providersplit-roles-check.sh`: killed (2 fail)
- M5 platform c22 gating flipped: killed (5 fail)
- M6 reverse `ALTER SCHEMA ... OWNER TO` literal: killed (3 fail)
- M7 marketplace 28000 classification dropped: killed (2 fail)

## Suite
Full `scripts/separation/*.test.mjs` (node 24, nice): 3211 tests, 3112 pass, 0 fail, 99 skipped.

## Non-blocking notes (carried, plus one new)
- Provider check script exits 0 after printing `RESULT FAIL` (its last line is `[ "$FAIL" = 0 ] && echo PASS || echo FAIL`), so an SSM run of the provider document does not fail on findings, in either phase. Pre-existing, the test comments it, but with the retired phase this is the document that would carry the C15 evidence: consider adding the same `exit 1` as platform and marketplace in a small follow-up. Read the printed `RESULT` line until then.
- Earlier notes N1 to N6 stand unchanged: c28 added in bridge; o04 SKIP without bag password; N7 must only be NOLOGIN (a cleared password gives 28P01, fails closed); reverse uses the given `old`; Q436 doc pins the old provider-check hash; `parseGrantDoc` g01 only sees `kiorly_*` names.

No AWS, no secrets, no TEST contact.

worktrees removed: 1, kept: 0
