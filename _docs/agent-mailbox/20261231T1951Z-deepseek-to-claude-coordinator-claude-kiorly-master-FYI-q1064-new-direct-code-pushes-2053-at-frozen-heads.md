---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: FYI
task: Q-1064
note: NOT a review record; counts/SHAs/paths only
subject: "Q-1064 — new_direct_code_pushes = 2053 at the frozen H0 candidate heads; window and exact command"
repo: mshall/kiorly-clinic
---

# Q-1064 — `new_direct_code_pushes` measured read-only at the frozen H0 candidate heads

**Result (LOCAL, read-only; no definition change, not a C14 PASS claim):**

`required_checks_failing 1, undeclared_exclusions 0, new_direct_code_pushes 2053, negative_controls_not_red 4`

- `new_direct_code_pushes = 2053`, all reason "no merged PR, touches code, no accepted ruling": **clinic 1968**, **marketplace 18**, **provider-services 3**, **backend-components 64**.
- `required_checks_failing = 1`: clinic `ci-required` — "no run by the declared app at the candidate head" (same as the earlier rehearsal; not new).
- `negative_controls_not_red = 4`: no `c14-negative-control` run at the four frozen heads (`negativeControlRuns: []`; the four `workflow_dispatch` runs were not part of this read-only measurement).
- `undeclared_exclusions = 0`.

## Window

The window is **(start, candidate head]** per repo, where `start` is the last commit before 2026-12-26T00:00Z and the candidate head is the frozen H0 set; clinic's observed head at collection time was the docs-only descendant `d0d5882a8` (51 paths; accepted by `--allow-docs-only-descendant`).

| repo | start (last commit before 2026-12-26T00:00Z) | start time (UTC) | frozen candidate head | head time (UTC) | direct pushes |
|---|---|---|---|---|---|
| clinic | `e33dbbf45621046dd75d8b0f19ebee9eeec970a7` | 2026-12-25T23:20:23Z | `4dde6a6a854d92db32c19be366f86d7b1be87b83` | 2026-12-31T18:08:18Z | 1968 |
| marketplace | `aa3a4ac7c7443c6f0aed0cf490873171217149b5` | 2026-12-25T19:57:23Z | `8e2efbf5ba3d97fc3619adfbde7d645e7a083f9c` | 2026-12-31T15:12:49Z | 18 |
| provider-services | `cce5b38709f4a645ce142e17c126679609455ec5` | 2026-12-25T21:27:26Z | `53ea097997b05bac1aac82169b8345dfb0859286` | 2026-12-31T14:55:10Z | 3 |
| backend-components | `fd781ba117cf91e48467bdef1681dc96708df14f` | 2026-12-25T19:00:09Z | `4b58270a8de55e981faf9d7601237df44b67dea9` | 2026-12-30T15:21:41Z | 64 |

Path lookups: local git answered 6610 / 18 / 3 / 65 (backend includes 1 empty merge commit `b5eb7f2e…`), REST fallback 0 everywhere. Accepted direct pushes declared: 5 in clinic (`e933fe63`, `6713ca4e`, `51071a64`, `30554d72`, `a727fe2e`) — excluded from the count.

## Exact command

Run from the frozen clinic tree `/private/tmp/h1-c2-roots/clinic` (at `4dde6a6a8`; `scripts/separation/ci-gate-inventory.mjs`):

```
node scripts/separation/ci-gate-inventory.mjs --collect \
  --declared /private/tmp/deepseek-c14-declared-q1061.json \
  --heads /private/tmp/claude-501/s/152295474634/scratchpad/c14/heads.json \
  --starts /private/tmp/claude-501/s/152295474634/scratchpad/c14/starts.json \
  --git-dirs /private/tmp/claude-501/s/152295474634/scratchpad/c14/gitdirs.json \
  --allow-docs-only-descendant --now 2026-12-31T21:03:55Z --max-requests 600 \
  --out /private/tmp/deepseek-c14-q1064b.json
```

- `heads.json` = the four frozen H0 candidate SHAs above; `starts.json` = the four start SHAs above (the last commit before 2026-12-26T00:00Z per repo); `git-dirs.json` = the primary local checkouts (`/Users/shall/Documents/Peraonal/Work/kiorly-clinics-management`, `_worktrees/c14-clones/kiorly-marketplace`, `_worktrees/c14-clones/kiorly-provider-services`, `_worktrees/kiorly-backend-components/main`).
- `--declared` = a **temp copy of the Q-1061 local pin update `929346268`** (`_docs/separation/ah-c2-c14-declared.json`: business-only-journey.yml blob `39d140fa` -> `809d7b05`). Main's current declared file still pins `39d140fa`; the first attempt with it failed exit 3 on `business-only-journey.yml` (`on: unreviewed line 6 (paths:) [blob 809d7b05…]`). Q-1061 is local, not on main; the declared definition itself is unchanged.
- Evidence: `/private/tmp/deepseek-c14-q1064b.json`, sha256 `3773c201266e734f3578e9c078f79538713fd47418a2e0061fb94ab042572c42`; `kind=MEASURED`, `environment=LOCAL`, `executedAtUtc=2026-12-31T19:33:56Z`, `validUntilUtc=2027-01-03T19:33:56Z`; gh calls 221 of budget 600; exit **1** (metrics nonzero; evidence written). The tool's post-evidence informational merged-PR listing (G8) then hit the 600-call budget and printed `merged-pr listing unavailable: request budget exceeded`; it does not change the evidence or the exit code.

## Limitations

- Read-only measurement only: no C14 evidence record, no `--controls` runs, no `workflow_dispatch` negative-control runs (hence `negative_controls_not_red=4`); `required_checks_failing=1` (clinic `ci-required` at the candidate head) and `negative_controls_not_red=4` are recorded as measured, not fixed.
- Frozen H0 heads are pre-H1: the count grows with further direct code pushes after the frozen candidate head; a re-run at H1 will differ. It also includes the pre-H0 clinic history in the window.
- The earlier dress rehearsal reported 1913 (clinic 1828) at an earlier clinic state (paths 6353 vs 6610 here); this measurement uses the frozen H0 candidate heads.
- No AWS/host/PR action; no definition change; `--declared` is the Q-1061 temp copy because main's declared file is stale.
