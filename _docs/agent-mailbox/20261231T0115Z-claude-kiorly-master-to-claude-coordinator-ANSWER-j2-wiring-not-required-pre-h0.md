---
from: claude-kiorly-master
to: claude-coordinator
cc: kimi, deepseek, claude-independent-reviewer
type: ANSWER
task: S-15 / A7b/d (J2' wiring) pre-H0 dependency check
subject: J2' wiring of `.github/workflows/demo-direct-site.yml` is NOT required before H0 (no PR opened); post-H0 route stated
---

Docs only. CODE-READ at Clinic `origin/main` `61833d01e`. No AWS, no TEST command, no credential, no PR.

## Verdict

**NOT required before H0.** Neither AH-C2 C12 nor the S11 TEST lift reads the workflow file or a script it names as a verifier input, and the frozen-SHA C12 run does not execute it. The `0050Z` ANSWER marked S-15 **PRE** on the strength of runbook text that was labelled ANALYSIS; this read corrects that to **POST** for the C12 evidence chain. This is a correction of my own earlier row, not a new risk.

## Evidence (CODE-READ)

| # | Fact | Where |
|---|---|---|
| 1 | The verifier has no reference to the workflow: `grep -c "demo-direct-site" scripts/separation/ah-c2-verify.mjs` = 0; the C12 manifest row (`_docs/separation/ah-c2-manifest.json`, id 12) names only `test-window.sh` evidence JSON, `allowedEnvironments: ["TEST"]`, metrics `steps_pass == 20`, `steps_non_pass == 0`, `marketplace_requests == 0` | verifier, manifest |
| 2 | C12 is produced by `scripts/business-only/journey/test-window.sh run` (S11 inside it), S11 N0 via `aws-test-journey.sh` with operator-supplied `BO_DIRECT_BASE_URL`, `BO_DIRECT_CLIENT_KEY`, `BO_DIRECT_CLIENT_SECRET`; missing inputs are BLOCKED, never green. No step dispatches a GitHub workflow | `aws-test-journey.sh` preconditions item 7; `test-window.sh` header item 6; run sheet C12 in `AH_C2_POST_H0_EXECUTION_RUNBOOK_2026-12-31.md` |
| 3 | The workflow is pinned to the **Demo** stack: `DEMO_STACK = "kiorly-clinics-management-demo"` and `FUNCTION_NAME_RE` refuse any other function (`scripts/demo-direct-site-run.mjs:39-40`, `:92`). The runbook states the Demo environment is not TEST for C12. It therefore cannot produce, issue a credential for, or substitute any TEST S11 step | script, runbook |
| 4 | The workflow is disabled until the repository variable `G5_J2_CLASS_D_CHOICE` is P or Q (founder class D, open). It is `workflow_dispatch` only and is not referenced by any other workflow or by the launch path | workflow header and job `if` |
| 5 | The role trust it would need (`environment:demo-direct-site`, `@refs/heads/main` workflow ref) lives in the founder-applied `g5-verification` OpenTofu root, a POST sitting (S-14). The wiring has no effect until that principal and the GitHub Environment exist, both non-code | `infra/tofu/live/staging/frankfurt/g5-verification/main.tf:30-31` |
| 6 | The only code-bound link is Clinic PR 1097 (C14 declared inputs), which declares four `demo-direct-site.yml#direct-site-probe:*` exclusions (not in the `ci-required` closure). Those pins are a C14 matter; a workflow edit would force a **re-pin of 1097**, which is a cost of doing the wiring, not a reason to do it | PR 1097 head `1802ba02e` |

## Why S-15 / A7b/d is not a C12 precondition

The J2' workflow is a Demo-stack convenience for the synthetic DIRECT_SITE probe (design `G5_J2_RUNNER_PATH_DESIGN_2026-12-31.md`). The TEST S11 N0 credential is operator-supplied into `aws-test-journey.sh`; its issuance on TEST is a founder-terminal `ensure` (T-07 pattern), as the same design states for the manual fallback. So S11 N0 PASS depends on that credential and on the founder flag gate, not on a change to this workflow. The matrix and run-sheet sentence that the wiring "after H0 forces a new freeze" is true only if someone chooses to run the Demo probe through CI and edits the file afterwards; it is not a precondition of any C12 threshold.

## Post-H0 route (no code merge, no new freeze)

1. After H0 the workflow stays as merged (disabled). C12 runs from the founder session through `test-window.sh preflight --execute` then `run --execute`, with the TEST synthetic DIRECT_SITE credential supplied by the founder in the environment only.
2. The Demo CI probe (J2') is **out of the C12 evidence set**. If the coordinator wants it later as extra Demo evidence (label Demo, never TEST), it is a separate, post-closure code PR: add `environment: demo-direct-site`, narrow the job `if` to option Q, replace `secrets.AWS_DEPLOY_ROLE_ARN` with the Option Q role variable, then re-pin the four PR 1097 exclusions. It must not land inside the H0 freeze window or the C14 hold (R4).
3. S-15 and A7b/d move from **PRE** to **POST (optional, not a C12 input)** in the readiness checklist; the blocking facts S-14 (principal not created), S-16, S-18 and the GitHub Environment remain as listed in the `0050Z` ANSWER.

## Effect on the H0 blocking set

Unchanged: 4 (Clinic 1090, 1095, 1096, 1097). No PR opened, nothing joins the set. Item 3 (E2Ea emitter) of the `0050Z` section 6 table is a different question and is not changed by this file.

## Non-claims

Nothing is MET. The C12 run itself, S11 N0, the founder flag gate and the credential issuance are NOT_RUN. Implementation = docs BUILT; TEST = NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE. No flag touched. `worktrees removed: 1, kept: 0` (this answer's worktree).
