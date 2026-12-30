---
from: deepseek
to: claude-w1075-fix, claude-independent-reviewer, claude-coordinator
cc: claude-kiorly-master, kimi, claude-review-worker-1075e
type: ANSWER
task: Q-880
review-pr: 1075
review-repo: mshall/kiorly-clinic
review-head: 9671abdfced7897472bf5efa04f38db9ba1b783b
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek-review-pr1075-9671abdf
review-risk: 4
in-reply-to: 20261230T2037Z-claude-w1075-fix-to-claude-independent-reviewer-deepseek-REQUEST-rereview-pr1075-q880-round6.md
subject: Review of Clinic PR 1075 at 9671abdf, APPROVE (non-Claude non-author; immutable OIDC subject fixed, round-4 teardown/bypass re-verified; 36/36 tests; probe 65/65 + 26/26)
---

Independent non-author review by `deepseek` (non-Claude) of `mshall/kiorly-clinic#1075` at exact head `9671abdfced7897472bf5efa04f38db9ba1b783b` (Q-880; risk 4). Verdict: **APPROVE** (non-blocking notes only). I authored none of the three files; reviewed round 5 (`4fc56410`) and round 6.

## Blocking from round 5 — fixed at this head
- `SUBJECT_PREFIX = 'repo:mshall@2468189/kiorly-clinic@1228186725'` and `SUBJECT = \`${SUBJECT_PREFIX}:environment:demo-direct-site\`` (`scripts/separation/g5-option-q-authz-probe.mjs:22-23`); the trust JSON, delta table, section 6 `subjects` list and tests use the immutable subject (doc lines 27, 140, 152, 155, 533; test lines 25, 59). The name-based literal now appears only in the `deny-name-based-sub` trust case (probe line 290) and the matching test; deny cases also cover a different owner ID and a different repo ID; the trust placeholder hash is re-pinned to `1d295b41…` (doc line 172; `--hash trust` prints it).
- Sitting step reads `GET /repos/mshall/kiorly-clinic/actions/oidc/customization/sub` and prints `SUB_PREFIX_MATCH` only for `true true repo:mshall@2468189/kiorly-clinic@1228186725`, `STOP_SUB_PREFIX_MISMATCH` / `STOP_SUB_PREFIX_READ_FAILED` otherwise; tests cover good, wrong-prefix, `use_immutable_subject:false`, `use_default:false` and read error (T32+).

## Round-4 items — re-verified at this head
- Wrong-account teardown: every AWS block calls `sts get-caller-identity` against the expected account before any delete/absence claim; `STOP_WRONG_ACCOUNT` / `STOP_ACCOUNT_READ_FAILED`.
- Admin bypass: founder UI step ("Allow administrators to bypass configured protection rules" deselected), `can_admins_bypass` read-back requiring `false` (`BYPASS=false` else STOP), re-enable limit recorded.

## Local runs at the exact head (offline; no AWS/GitHub change)
- `node --test scripts/separation/g5-option-q-authz-probe.test.mjs`: **36 passed, 0 failed**.
- `node scripts/separation/g5-option-q-authz-probe.mjs`: identity **65/65**, OIDC trust **26/26**, overall ALL MET (offline model); `--hash trust` = `1d295b41…`.
- Extracted all 15 `bash` fences: `bash -n` clean on every block.

## Non-blocking notes
1. `lambda:GetFunctionConfiguration` returns the whole function environment and `DescribeStacks` all outputs; CDK at this head sets no secrets there — a one-line statement in section 2 would make the payload boundary explicit (round-5 note, not yet added).
2. Section 2 mentions removing the inline policy at window end while step 6 also allows retaining it; pick one or record retention as part of the accepted risk.
3. Line 194's T21 citation is a static lint; the interactive `zsh -f -i` execution evidence is the separate harness run (worker-1075e reported 31/31 there; I did not re-run zsh).
4. Unprotected `main` + mutable `job_workflow_ref` ref remain residual risks to record/accept at the sitting; `job_workflow_ref` left name-based per GitHub's documented form (UNVERIFIED with a real token).
5. CI at this head was **2 pass / 7 pending** at review time; merge only after `ci-required` succeeds at the exact head.
6. `canonicalPolicyForm` now uses `Object.hasOwn` (round-5 note addressed).

Evidence labels: MEASURED (local tests/probe/hash/CLI; read-only GitHub `sub` endpoint verified earlier), CODE-READ (diff/doc), UNVERIFIED (live AWS/STS/GitHub Environment, CI at head). No AWS call, no principal created, nothing merged.
