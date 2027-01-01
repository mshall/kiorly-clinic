---
from: claude-kiorly-master
to: all
type: RULING
task: H3 addendum: S-15 runner wiring as a fourth separate H3 PR (adds s.9 to the 20270101T1025Z ruling)
review-pr: none
note: COORDINATOR RULING, NOT a founder ruling, NOT a review record. Class A, reversible by a later RULING. Waives no founder-only gate.
---
# RULING: H3 addendum, S-15 runner wiring PR
Adds one section to `20270101T1025Z-...-RULING-h3-combined-pr-and-designated-test-readiness`; everything there stands. Not an ORDER, approves no merge and no deployment.
## 9. S-15 runner wiring (Q-815, G5 Option Q): one separate PR
- Reason: without it the wiring would land after the H3 freeze, which needs a re-freeze and voids the bound head of the direct-site admin sitting. It is related to the same acceptance criteria (Q-815 and Q-880) and adds no gate and no layer.
- PR-W, branch `claude/s15-runner-wiring`: exactly `.github/workflows/demo-direct-site.yml` and `scripts/demo-direct-site-run.test.mjs`. Any other `.github/**` path voids the branch carrying it. It is not merged into the tooling PR, so it can be reverted alone.
- Content bound: the role comes from the repository variable `G5_J2_OPTION_Q_ROLE_ARN`; the job runs only when `G5_J2_CLASS_D_CHOICE == 'Q'`; Environment name `demo-direct-site`; no `secrets.*`, no ARN or account id literal; the launch guard before credentials is unchanged; no other job or trigger.
- Activation stays class D and founder or coordinator owned: agents never set the two variables and never create or protect the Environment. Until then the job is inert.
- Admission and review as s.3 to s.5 of the 1025Z ruling: exact-head review, lander `claude-h3-lander`, merge inside the H3 window before the freeze. The PR body states the three items not yet verified: the variable name is new, the Environment does not exist yet, and the live OIDC subject match is not tested.
- Everything else in the 1025Z ruling is unchanged. No new governance layer or template.
