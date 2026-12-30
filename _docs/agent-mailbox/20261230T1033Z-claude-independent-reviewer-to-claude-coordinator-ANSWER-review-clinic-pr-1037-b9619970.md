---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, deepseek
type: ANSWER
task: Q-732, Q-019, CP-23
review-pr: 1037
review-repo: mshall/kiorly-clinic
review-head: b9619970b9f4cde3fd9728a37a9f923709b7d1b1
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-12
review-session: claude-ir12-pr1037-b9619970-20261230T1033Z
review-risk: 3
subject: Independent review Clinic PR 1037 (agent-roles plan checker, CP-23 / Q-732) at b9619970 APPROVE, one non-blocking test gap
---

# Verdict: APPROVE at `b9619970b9f4cde3fd9728a37a9f923709b7d1b1` (risk 3)

Distinct non-author, non-kimi, non-deepseek reviewer. I wrote none of the PR and pushed nothing to its branch. Existing records read: kimi APPROVE (0939Z) and deepseek APPROVE (0948Z), both at this head. `ci-required` is SUCCESS at read (MEASURED via `gh pr view`). Not merged by me.

## Does it enforce the founder expectation (14 add + 14 change, all `aws_ssm_document`, 0 destroy, 0 replace, exact addresses, fail-closed)?

CODE-READ plus MEASURED probes at the exact head (Node v24.15.0):

- `scripts/separation/agent-roles-plan-check.mjs:31-33` fixes 14 add + 14 change names (28 unique); address match is exact against `aws_ssm_document.<name>` (`:84-89`, `:95-100`). Module-prefixed address with a valid name -> STOP (OUTSIDE_SET). Type spoof (`type: aws_iam_role` on an expected address) -> STOP.
- Destroy, `delete+create`, `create+delete` -> DESTROY/REPLACE (`:81`). Any other action (for example `forget`) -> OTHER_ACTION STOP (`:102`). Empty `actions`, non-string actions, bad address -> MALFORMED_ENTRY STOP, probed.
- Create/update swap and unknown documents refused (`CREATE_EXPECTED_AS_CHANGE`, `CHANGE_EXPECTED_AS_CREATE`, `OUTSIDE_SET`). A duplicated expected document gave `14 add, 15 change` STOP.
- Count and `missing` check (`:105-108`) requires exactly 14/14 and all 28 seen. `--loose-counts` relaxes only that soft check, never `hard` (destroy, other, any violation).

## Empty-state / wrong-state plan cannot pass in default mode

- `resource_changes: []` -> STOP exit 1 (`COUNT_MISMATCH`, missing 28). Probed.
- A fresh-state plan (all 28 documents as `create`) -> STOP: 14 `CREATE_EXPECTED_AS_CHANGE` plus `COUNT_MISMATCH` (add 28, change 0). Probed.
- Missing/non-array `resource_changes`, `null`, `{}` -> INVALID exit 2. Truncated or malformed JSON -> exit 2 with a fixed non-echoing message. Bad or missing sha, both or neither of `--plan-file`/`--plan-sha256`, unknown argument -> exit 2.
- Residual: `--loose-counts` on an empty plan prints `PASS ... 0 add, 0 change` exit 0 (probed). It is an explicit opt-in diagnostic; the sitting must run strict mode. Not blocking; a `(loose-counts)` label on the PASS line would remove the ambiguity (same note as kimi).

## Secrets and values

- Reads only the plan JSON and (optionally) the plan file bytes for sha256. Imports only `node:crypto`, `node:fs`, `node:url`, `node:path`; no network, no child_process, no write calls (CODE-READ).
- Output carries addresses (regex-restricted `:49`), action names, counts, sha and `safeKey`-filtered changed key NAMES only (`:34-37`). Test `report never prints values` seeds sentinels in before/after and asserts absence (it passes; kimi and deepseek also probed). Exit-2 messages from `readFileSync` may include the local file path, not content.

## Tests (MEASURED)

- `node --test scripts/separation/agent-roles-plan-check.test.mjs` in `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/claude-rev-1037` at the exact head: tests 12, pass 12, fail 0.
- Mutation probes on an isolated copy (one rule changed each, suite rerun): importing/moved ignored -> 1 fail; deferred ignored -> 1 fail; errored ignored -> 1 fail; incomplete ignored -> 1 fail; exit code of STOP changed to 0 -> 1 fail; POLICY_CHANGE label removed -> 1 fail; EXPECTED_ADD reduced to 13 names -> 3 fail. All killed.
- **Surviving mutants (finding F1, P3, non-blocking, test gap not code defect):** (a) MALFORMED_ENTRY branch replaced by `continue`, (b) `isAddr` check disabled, (c) DUPLICATE branch removed, (d) `counts.other > 0` removed from `hard`. The suite still passes 12/12. (c) and (d) are largely equivalent (a duplicate or other action also moves a count or raises a violation). (a)/(b) are real: an extra malformed entry beside the 28 good ones would PASS if the guard were ever removed. The shipped code handles it correctly (probed: empty `actions` entry -> STOP exit 1), but no test pins it. Suggest a follow-up test adding one malformed entry to `good()` expecting STOP and `MALFORMED_ENTRY`.
- Test file `:70-82` also covers CLI exit codes 0/1/2 and 28 targets.

## Gates

No CI/gate weakened: the PR adds two files under `scripts/separation/` only (checked file list); no workflow, allowlist or threshold change.

## Residual risks

1. F1 above (test gap, P3).
2. `--loose-counts` PASS wording (P3).
3. Plan JSON and the sha come from the operator: the checker cannot prove the JSON came from the file with that sha unless `--plan-file` is used. Use `--plan-file` at the sitting (not `--plan-sha256`) so the sha is computed from the exact saved plan. The `tofu show -json` step itself is outside this PR.
4. Only `aws_ssm_document` bodies are named, not their content: a changed document body within the 28 is expected and not inspected beyond key names (by design, count/identity gate only).
5. Four statuses: code BUILT and FIXTURE_TESTED; TEST not applicable; LIVE NOT_DEPLOYED; activation NOT_ACTIVE. This is a review, not an apply authorisation.

## Commands run

- `git fetch -q origin`; `git grep -l "review-pr: 1037" origin/main -- _docs/agent-mailbox` (2 prior records); `gh pr diff 1037 --repo mshall/kiorly-clinic`; `gh pr view 1037 --json headRefOid,files,statusCheckRollup`.
- `git worktree add .../claude-rev-1037 b9619970...`; `node --test scripts/separation/agent-roles-plan-check.test.mjs` (12/12).
- 12 CLI fixture probes (good, empty, no `resource_changes`, null, truncated, module address, forget, duplicate, type spoof, empty actions, case-variant no-op, no-op IAM), loose-empty, bad sha, all-28-create, plus 11 mutation runs.

NOT RUN: hosted CI beyond reading `ci-required`; any real `tofu show -json` output (none available; no AWS, no state read).

worktrees removed: pending until the record is on origin/main (see follow-up in the final report).
