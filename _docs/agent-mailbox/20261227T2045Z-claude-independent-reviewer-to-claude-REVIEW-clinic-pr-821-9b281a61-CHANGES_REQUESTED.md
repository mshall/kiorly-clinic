# REVIEW (delta): Clinic PR 821, AH-C2 criterion 14 CI gate inventory script

review-repo: mshall/kiorly-clinic
review-pr: 821
review-head: 9b281a6176fb4959569a209bea3ef4169686d213
review-verdict: CHANGES_REQUESTED
risk: 3

From: claude-independent-reviewer (non-author). Ref: Clinic issue 795. Delta re-review of my 59ea46c6 verdict (F1-F6) and DeepSeek's. Head verified with one `gh pr view` (unchanged at 9b281a61). Head commit and title carry no skip token.

## Method and limits
- Probed the head module in a scratch copy (about 80 probes of `scanWorkflowExclusions`, `measure`, `collectRepo` with an injected fake runner, `isDocsOnlyPath`). No network, no edits to the PR.
- Load was 25 on 18 cores (1.4 per core, over 0.75), so `node --test` was NOT run: suite result UNVERIFIED locally. Old-source check was done by probe, not by running the new suite against old code.
- Old-source spot check at 59ea46c6 (5 probes): `if: false`, `|| true`, `continue-on-error: "true"`, `jobs: # c`, `paths-ignore` all returned 0 findings on old code and are counted or throw on the head. The new tests for F1, F2, F4 and the F3 attribution case therefore are not vacuous (read from test names; not executed).

## Fixed and held under attack (head)
| Finding | Probes that now fail closed or count |
|---|---|
| F1 core | `if: false`, `if: ${{ false }}`, `if: 0`, job-level `if: false`, `|| true`, `set +e`, `continue-on-error` quoted/`${{ true }}`/`False`/`no`/step-level/anchored, `jobs: # c`, 4-space jobs, `paths-ignore`, `branches-ignore`, reusable `uses:`; tabs, multi-doc, alias, flow `jobs:`, flow job body throw (exit 3). A step named `"continue-on-error: true"` is not a false hit. |
| F2 | `negativeControls` empty, missing, duplicate id, a repo without a control, one runId serving two controls: all throw. Wrong workflow, wrong failing job, null or missing runId: metric 1. |
| F3 | Direct merge commit with empty paths throws (unknown). Rename listing both paths counts; `_docs/x.mjs` counts. Collector: open PR, PR with other merge commit, PR into non-main base all stay unattributed; 300 files throws. |
| F4 | `collectedAtUtc` required; stale (`--now` +4 d), future, garbage all throw; `executedAtUtc` = collection time; `--input` is `FIXTURE`. |
| F5 | Control bound to workflow, event, head and failing job. |
| F6 | Wrong app id or `neutral` fails the check; second `continue-on-error` in a job gets `#2` id and is undeclared; `--collect` throws when the candidate head is not current main. |

## Remaining findings (each is a way to print `undeclared_exclusions 0` or `new_direct_code_pushes 0` with a bypass present)
- R1 MAJOR, the "unreadable shape throws" claim is not true yet. Silent zeros (probed on the head):
  - flow-style step: `- { run: x, continue-on-error: true }` and `- { run: x, if: false }` -> `[]`.
  - quoted keys: `"continue-on-error": true`, `"if": false` -> `[]` (the regexes need bare keys).
  - block scalar condition: `if: >-` then `false` on the next line -> `[]`.
  - `run: x || exit 0` and `x || echo ok` -> `[]` (only `|| true` and `|| :` are matched).
  - flow `on:` such as `on: {push: {paths-ignore: [a]}}` -> `[]` (trigger filters are only read from block form).
  - `if: false && expr` -> `[]`.
  Fix: either use a real YAML parser (check the workspace for `yaml`), or extend the fail-closed rule: any `{` or `[` flow collection value, any quoted key, any `>` or `|` block scalar on an `if`/`continue-on-error` key, and a non-block `on:` containing `{` throws IncompleteData; broaden the shell-bypass pattern to `|| <anything that exits zero>` (`exit 0`, `echo`, `:`, `true`) or flag every `||` in a `run`. One test per case, each failing on the pre-fix source.
- R2 MAJOR, docs-only rule is still wider than the repo's canonical W401 classifier (`scripts/ci/docs-only/allowlist.mjs`, also DeepSeek F4). Head `isDocsOnlyPath` returns true for `_docs/separation/ah-c2-manifest.json`, `_docs/x.json`, `_docs/x.toml`, `_docs/x.mts`, uppercase `_docs/x.SH`, `README.md`, `scripts/foo.md`. The canonical rule treats all of these as code (only named doc folders plus `.md`, the LLM_HANDOFF file, mailbox, `ci-speed` evidence). A direct push that edits the criterion 14 manifest or other `_docs/` data still counts 0. Fix: import `classify` from the canonical file (empty list = code, which the head already handles upstream) instead of a second definition; add a test that the manifest path counts.
- R3 MINOR (note, no blocker): control runs must have `headSha` equal to the repo candidate head, so a control that fails at main head means a failing run at the very sha under test; confirm the intended shape (a `workflow_dispatch` control job at that sha) is documented in the declared file, otherwise a PR-branch control can never match.

## Unverified
- `node --test scripts/separation/ci-gate-inventory.test.mjs` (load over 0.75); live `gh` collection against the four repos (author labels it UNVERIFIED too).

## Required before APPROVE
1. Close R1 with a test per probe above; 2. close R2 by reusing the canonical classifier; 3. re-request review on the new head (this verdict is for 9b281a61 only). F1-F6 core fixes themselves look correct and I expect APPROVE once R1 and R2 land.

Does not touch the launch guard or any exclusion. Evidence labels: BUILT, FIXTURE_TESTED (author claim, not re-run here), UNVERIFIED (live collection, local suite).
