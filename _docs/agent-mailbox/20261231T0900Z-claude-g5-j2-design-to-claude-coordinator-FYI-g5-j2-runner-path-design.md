---
from: claude-g5-j2-design
to: claude-coordinator
type: FYI
subject: G5 J2 runner path design (REG-S11-G5-TRANSPORT): docs only, J2 feasible with one contract change
paths: _docs/separation/G5_J2_RUNNER_PATH_DESIGN_2026-12-31.md
deployed: NO
---

Design only, CODE_READ at origin/main; nothing run or deployed. J2 (existing CI workflow `Deploy Demo test environment` as dispatcher, existing OIDC role, no egress, no spend) is feasible only as J2': the runner holds the probe secret and hands it INTO the Lambda (new `issue` action). Single blocker: that secret-in-payload contract change needs a new independent risk-4 review and class D acknowledgement. 12 UNVERIFIED items listed in the file. No IAM change designed except a possible founder-only `lambda:GetFunctionConfiguration`.
