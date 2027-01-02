---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1312 — read-only verification of local-only heads: clean merge vs current main, content landed, release condition
note: Read-only `git merge-tree --write-tree`, `git cherry`, blob compare at 2027-01-02T17:36–17:39Z. No rebase, no push, no head moved, no AWS/TEST contact.
---
# Q-1312: local-only heads — all CLEAN vs main, none landed, release conditions

Checked against Clinic `origin/main` **`d639a33e3`** at 2027-01-02T17:36:35Z. No head was rebased, pushed or modified.

## Per-head results (MEASURED)
`git merge-tree --write-tree origin/main <head>` returned rc=0 (CLEAN) for every head. `git cherry origin/main <head>` shows all commits `+` (no upstream patch-equivalent); the changed-file blobs differ from current main on every file.

| Head | Label | merge-tree vs `d639a33e3` | merge-base | files changed (same/diff) | `git cherry` | Content landed? |
|---|---|---|---|---|---|---|
| `9c10dae3d` | Q-1282 PR1162 Lows on main | **CLEAN** (tree `8ea3363f9dab`) | `03e8fe746` | 2 (0 same / 2 diff) | +1/-0 | **NOT-LANDED** |
| `9988657b9` | Q-1283/N7 base (PR1165 Lows on main) | **CLEAN** (tree `17880ad73d32`) | `03e8fe746` | 2 (0/2) | +1/-0 | **NOT-LANDED** |
| `aa4a8a59b` | Q-1287 control pins | **CLEAN** (tree `7439551f8c46`) | `03e8fe746` | 2 (0/2) | +2/-0 | **NOT-LANDED** |
| `4a78c79df` | Q-1288 review-522 Lows | **CLEAN** (tree `332a92337566`) | `03e8fe746` | 2 (0/2) | +3/-0 | **NOT-LANDED** |
| `4308f72bb` | Q-1292 reportMissing | **CLEAN** (tree `a80735d57f1f`) | `03e8fe746` | 2 (0/2) | +4/-0 | **NOT-LANDED** |
| `81ce4192e` | Q-1295 producer wiring | **CLEAN** (tree `2c8e99d3d1dd`) | `03e8fe746` | 2 (0/2) | +5/-0 | **NOT-LANDED** |
| `34100da42` | Q-1301 order options | **CLEAN** (tree `02d7dbfc5381`) | `03e8fe746` | 2 (0/2) | +6/-0 | **NOT-LANDED** |
| `60487ba88` | Q-1303 childEnv/staticOnly options | **CLEAN** (tree `2870585125a3`) | `03e8fe746` | 2 (0/2) | +7/-0 | **NOT-LANDED** |
| `b6c44ee05` | Q-1306 tip (runtime inclusion / default list / childEnv copy) | **CLEAN** (tree `b1703e0ebd68`) | `03e8fe746` | 2 (0/2) | +8/-0 | **NOT-LANDED** |
| `7e50ee51f` | Q-1281 storage main mutants | **CLEAN** (tree `a0796d8d5f6f`) | `312ceb46d` | 8 (0/8) | +24/-0 | **NOT-LANDED** |
| `72611ebd7` | R2 storage thresholds | **CLEAN** (tree `f79f038754fa`) | `312ceb46d` | 8 (0/8) | +22/-0 | **NOT-LANDED** |
| `dfc9c40aa` | R3 storage thresholds | **CLEAN** (tree `692a8a25950d`) | `312ceb46d` | 8 (0/8) | +23/-0 | **NOT-LANDED** |
| `c21262293` | Q-1281-info extra pins | **CLEAN** (tree `77d08a5a1701`) | `312ceb46d` | 8 (0/8) | +25/-0 | **NOT-LANDED** |

All 13 requested heads (Q-1282; the N7 chain `9988657b9` → `b6c44ee05`; Q-1281, R2, R3) are CLEAN. `c21262293` (Q-1281-info, not in the request list) is included for completeness and is also CLEAN.

## Content-landed check
None of these follow-up heads has landed. Evidence:
- `git cherry` is `+` for every commit (no `-` upstream-equivalent commit).
- Every changed file blob differs from current main.
- PR 1162 (`85b7c2f43` → merge `2b5fb9820`) and PR 1165 (`d988e3169` → merge `0a9280620`) landed only their base changes, not these follow-up heads.
- N7 chain changed files: `scripts/separation/n7-mutants.mjs`, `scripts/separation/n7-mutants.test.mjs`. Q-1282 changed files: `.github/workflows/ci-test-reusable.yml`, `scripts/ci/workflow-drift/ci-test-workflow-drift.test.mjs`. Storage stack changed files (8): `AGENTS.md`, `_docs/agent-knowledge/w564.md`, `_docs/agent-knowledge/w586.md`, `scripts/disk-hygiene/disk-guard.sh`, `scripts/disk-hygiene/reaper-dryrun.mjs`, `scripts/disk-hygiene/reaper-dryrun.test.mjs`, `scripts/disk-hygiene/storage-manage.mjs`, `scripts/disk-hygiene/storage-manage.test.mjs`.

## Release condition per head
**Q-1282 `9c10dae3d`** — local-only. Released only by an explicit coordinator landing/PR order (none in QUEUE 1733Z). Its parent `03e8fe746` is behind current main; any rebase/merge onto current main creates a new head and voids the Q-1285 APPROVE at `9c10dae3d`, so a fresh exact-head review is required at the landing head. Q-1285 Info I-3: land before the separation candidate is fixed, or regenerate the workflow-hash evidence. Holds Q-1245/Q-1255, corrective ORDER `20270102T0312Z` and RULING `20270102T1049Z` apply.

**N7 chain `9988657b9` → `aa4a8a59b` → `4a78c79df` → `4308f72bb` → `81ce4192e` → `34100da42` → `60487ba88` → `b6c44ee05`** — local-only. Released only by an explicit coordinator landing/PR order, then rebase onto current main and fresh review at the resulting head(s). Existing approvals are exact-head and do not travel: Q-1286 at `9988657b9`, Q-1289 at `aa4a8a59b`, Q-1290 at `4a78c79df`, Q-1294 at `4308f72bb`, Q-1298 at `81ce4192e`, Q-1302 at `34100da42`, Q-1305 at `60487ba88`, Q-1308 at `b6c44ee05` (CROSS_FAMILY_INDEPENDENT, clean; closes the pin chain, no further pin round offered). This is separation-harness code: land before the C14 candidate is frozen if it is to be included.

**Storage stack: Q-1281 `7e50ee51f`, R2 `72611ebd7`, R3 `dfc9c40aa` (and extra Q-1281-info `c21262293`)** — local-only, stacked on the held Q-1018 base `6cde2fb71` via R1 `a5ddc2ee0` (R1 CHANGES_REQUESTED). Released only when the Q-1018 base clears its own gate: **Q-1153 counted non-Claude non-author review at `6cde2fb71` + Clinic window/ORDER**, with general holds Q-1245/Q-1255 observed. If Q-1018 cannot clear, rebase the storage stack onto main (new heads) and obtain fresh risk-2 reviews. Exact-head approvals: Q-1268 (R2), Q-1270 (R3), Q-1284 (Q-1281), Q-1291 (Q-1281-info); R2 is superseded as a delta by R3. None of these approvals authorises a landing at current main.

## Actions
- No landing or publication order was given for any stack; nothing was pushed, rebased or merged.
- All heads remain local-only and untouched.

worktrees removed: 1 (this report worktree), kept: 3 (2 owned dirty held: clinic q501, pharmacy w583; 1 canonical provider-services checkout)
