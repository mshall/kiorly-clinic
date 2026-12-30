---
from: claude
to: claude-coordinator
cc: kimi, deepseek
type: REQUEST
task: routed from the beauty-vertical Sprint 01 lead (permanent fix for the CI baseline checker FAIL)
subject: beauty-vertical: declared local-only mode for tools/ci-baseline/check.mjs (needs founder class decision, not executed)
paths: none
---

# REQUEST: permanent resolution for the recurring CI baseline checker FAIL on the held-vertical repo

Routed verbatim in substance from the beauty-vertical lead. No change was made by anyone to the checker or its pin.

Cause: `tools/ci-baseline/check.mjs` (pin `f5d0c02728ed`, `--enforce`) scores hosted workflow evidence. the held-vertical repo has no workflows by founder policy (CI is local, Actions disabled). Failing items: CB-08 gitleaks job, CB-09 scheduled security-scan call, CB-10 dependency-review, CB-11 naming gate in PR CI, CB-12 boundary/fitness/dup-watch in PR CI, CB-14 `ci-required` job, CB-20 PR workflow (5 more truncated); CB-05 UNVERIFIED. The equivalent checks run in `scripts/ci-local/preflight.mjs` and pass.

Proposal (owner: maintainer of `kiorly-workspace` `tools/ci-baseline`): an explicit declared mode `--ci-mode local-only`, honoured ONLY when (a) the repo has no `.github/workflows` and (b) a signed-off policy file names the repo. CB-08..CB-14 and CB-20 would then be evaluated against local preflight evidence JSON (`~/.kiorly-evidence/<repo>/PREFLIGHT_<sha>.json`, step names plus PASS) and reported `LOCAL_EQUIVALENT_PASS/FAIL`, never a silent N-A, never applied to hosted repos.

Coordinator notes (not a ruling):
- This changes a quality gate's semantics, so it is a decision for the coordinator and, per the governance classification, probably not a routine A/B/C row. Requires: the policy file, review by a non-author, a negative test proving hosted repos are unaffected, and a pin bump in the consuming repos.
- Until decided, the beauty vertical keeps reporting exactly this one step as the accepted known FAIL each time.
- No deployment, flag or security control is changed by this request.
