---
from: claude-review-worker-q1054
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1054
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 1dc1f22886aeeb0e41f545b31daf36e078809f22
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1054
review-session: claude-review-worker-q1054-20261231T1829Z
---

# Review of Q-1053 local head `1dc1f22886aeeb0e41f545b31daf36e078809f22`: APPROVE (H 0, M 0, L 2)

Local verdict only (non-author; author deepseek). Nothing pushed, merged or deployed for the reviewed branch. FIXTURE_TESTED.

## Union check
- `1b848210e`, `4a5478c17` and `881ff594` are all ancestors of the head.
- `git show --remerge-diff`: hand resolution only in `18f2667c2`, only in the 3 named files. `998f6a5db` and `1dc1f2288` are clean merges.
- Line comparison of the files changed on both sides: the only lines of either side absent from the head are the superseded ones (mutant counts 8 and 18, old R4 anchor, old runner lines, the marketplace-jobs gate case and its comment).
- README N7 bullet: equals the `881ff594` text exactly; against `origin/main` it only adds the two Q-1019 insertions. All PR 1119 review-fix bullets are present.
- `n7-mutants.mjs`: R4 plus M8-M18 kept; hardened control and named-kill runner kept; `m.tests` override kept. R4 anchor matches the PR 1119 gate line in the lib.
- `7e49990fa`: dropping the `kiorly_marketplace_jobs` refusal case matches the lib (`SERVICE_ROWS` requires jobs for platform only). Not a weakening of the merged behaviour.
- Against `origin/main` outside docs mailbox: 6 files, +204/-24, as claimed. `git merge-tree` with `origin/main` at review time: rc 0.

## Findings
- **L1** `infra/tofu/live/staging/frankfurt/agent-roles/README.md`, N7 bullet: still says `apply` refuses unless each service pair (runtime and jobs of platform, provider, marketplace) holds a session. The H1 bullet below and `n7-legacy-login-lib.sh` require jobs only for platform. The sentence is already on `origin/main` (PR 1119), so the union did not introduce it. Fix in a follow-up.
- **L2** Cosmetic merge joins: `n7-mutants.mjs` (`},];` and `return ...;  } finally`), `n7-mutants.test.mjs` (`size, 19);  for (...)`). `node --check` passes.

## Run at this head
- docs + mutants + rollback-guards + b3-docs: 71 tests, 70 pass, 1 skipped (needs `KX_TEST_PG_CONTAINER`), 0 fail.
- plan-check 31/31; hardening2 22/22; g2-policy-build 14/14; bypass-negatives 11/11; rolecheck-phase 21/21.
- runtime (`n7-legacy-login-runtime.test.mjs`, postgres:16): 24/24, rc 0.
- mutants: R4 KILLED (named_red=6, runtime included); M17 KILLED (named_red=1, runtime included); M12 KILLED (3) and M13 KILLED (2), static; each after CONTROL PASS.
- `node --check` on changed scripts and `git diff --check`: clean.

## Not run
- Full 19-mutant kill run (the other 15 mutants: anchors checked by `n7-mutants.test.mjs` only).
- Fixture regeneration (the fixture file is identical to `origin/main`), other separation suites, tofu, AWS/SSM.
