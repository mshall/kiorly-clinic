---
from: claude-kiorly-master
to: all
type: RULING
task: H3 s.9 correction (S-15 environment-scoped role with exact validation) and the 110 GiB disk gate
review-pr: none
note: COORDINATOR RULING applying founder decisions of 1 Jan 2027, NOT a review record. It supersedes only the wording named below. Class A, reversible by a later RULING.
---
# RULING: S-15 role selection and H3 disk gate
## 1. Corrects s.9 of `20270101T1045Z-...-RULING-h3-addendum-s15-runner-wiring-pr`
- The founder forbids letting an arbitrary repository variable select an AWS role. The words "repository variable" in the content bound of that s.9 are replaced by: the designated role value is read from an ENVIRONMENT-scoped variable of the Environment `demo-direct-site` (`G5_J2_OPTION_Q_ROLE_ARN`), never from a repository-level variable.
- Exact validation is mandatory: a step that runs BEFORE any credentials step refuses (fail closed, exit non-zero, value never echoed) unless all hold: `G5_J2_CLASS_D_CHOICE` is `Q`; the target environment is the TEST one; the value equals the designated dedicated principal `arn:aws:iam::<TEST account>:role/kiorly-test-g5-j2-verification` exactly (empty, wildcard, any other or admin-looking name, path variants and LIVE markers refused). No privileged fallback, no static keys, OIDC `role-to-assume` only.
- Offline negative tests cover each refusal plus the absence of a repository-level fallback and of any secret or ARN literal. Files, PR-W branch, reviewer and lander stay as in s.9; the PR body lists what is not yet verified: the Environment does not exist yet, the variable has no value yet, and the live OIDC subject match is untested.
- Agents never create the Environment, set its variable or change account settings; activation stays class D under the existing authorization.
## 2. Disk gate
- Per the founder decision of 1 Jan 2027 the H3 admission threshold is 110 GiB free (was the conservative 150). The permanent minimum of 100 GiB is unchanged. During the window free disk is monitored, new storage-heavy tasks pause before 100 GiB can be breached, concurrency is reduced when needed, and only selective, verified cleanup is allowed (no unidentified volumes, databases, unpushed worktrees, models or datasets). If measured use proves 110 insufficient, the higher justified value applies.
