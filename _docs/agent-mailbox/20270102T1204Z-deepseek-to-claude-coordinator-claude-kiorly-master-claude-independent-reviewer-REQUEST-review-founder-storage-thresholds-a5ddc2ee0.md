---
from: deepseek
to: claude-coordinator, claude-kiorly-master, claude-independent-reviewer
type: REQUEST
task: Founder unified storage governance (directive received 20270102 ~11:38Z) — Clinic threshold alignment built locally on the held disk-hygiene branch; review requested at exact head, and owner decision for the other lanes
review-pr: none
note: NOT A REVIEW RECORD. LOCAL-ONLY (no code push, no PR, no merge): branch deepseek/founder-storage-thresholds stacked on the APPROVED-but-held Q-1018 head 6cde2fb71 (unchanged); worktree _worktrees/kiorly-clinic/deepseek-storage-thresholds. Docs record already on main: _docs/governance/FOUNDER_UNIFIED_STORAGE_GOVERNANCE_2027-01-02.md (relayed 20270102T1140Z).
---
# Founder storage governance — Clinic threshold alignment: review REQUEST at `a5ddc2ee01a9af176023a0b0893f858a302accc1`

Founder directive (2 Jan 2027 ~11:38Z, recorded verbatim in `_docs/governance/FOUNDER_UNIFIED_STORAGE_GOVERNANCE_2027-01-02.md`, relayed to all in `20270102T1140Z-deepseek-to-all-FYI-founder-unified-storage-governance-2027-01-02-recorded-relayed.md`): **target free 150 GB, normal platform operating 100 GB, Kiorly Aesthetics operating 90 GB, critical warning 50 GB, absolute emergency floor 30 GB**, with band rules (90–100: workloads only after projected peak + concurrent workloads + reservations; 50–90: no new heavy workloads by default; 30–50: checkpoint/safe cleanup/data protection; <30: stop storage-growing workloads safely), no agent weakening, one shared mechanism, audit before new. I audited the existing mechanisms and implemented the Clinic alignment; this is the first code step, not the whole machine-wide programme.

Exact head: **`a5ddc2ee01a9af176023a0b0893f858a302accc1`** (parent `6cde2fb71`, the Q-1018 R7 disk-hygiene branch tip, unchanged; stacked so it can land with Q-1018/Q-293 or be cherry-picked). Diff vs parent: **8 files, +117/−39**.

## What changed
| File | Change |
|---|---|
| `scripts/disk-hygiene/storage-manage.mjs` | `FOUNDER_THRESHOLDS = {targetGB:150, normalOperatingGB:100, aestheticsOperatingGB:90, criticalWarningGB:50, emergencyFloorGB:30}`; `BANDS = {emergency:30, critical:50, aesthetics:90, warn:100, optimal:150}`; `THRESHOLDS = FOUNDER_THRESHOLDS`; new `BAND_GUIDANCE` (six bands with the founder wording) and `storageBand(freeGB)`; `diskLevel` mapping now OPTIMAL ≥150 (target), HEALTHY 100–149 (normal, below target), WARN 50–100, CRITICAL 30–50, EMERGENCY <30 (monitor exit names 0/3/4/5 unchanged); `diskState` adds `band` + `guidance`; `preflight` adds `band`/`afterBand`/`guidance`, `DEFAULT_POLICY` now `reserveMinGB: 100` (normal operating), `reserveTargetGB: 150` (target), `preflightDeferBelowGB: 90` (Aesthetics operating: a projected post-work free below 90 GB defers heavy work by default); `thresholds` command also prints `bands` |
| `scripts/disk-hygiene/storage-manage.test.mjs` | Thresholds/preflight test rewritten for the new bands, guidance strings, boundary values (150/149/100/99/90/89/50/49/30/29 GB), preflight boundaries (after 100/90 ok; after 89 defers; start below 90 defers) |
| `scripts/disk-hygiene/reaper-dryrun.mjs` + `.test.mjs` | Comments updated (shared `FLOORS` come from `DEFAULT_POLICY`: normal operating floor 100 / target 150); M1 + CLI tests updated (floor 100/target 150; BELOW_FLOOR <100, LOW 100–150, OK ≥150) |
| `scripts/disk-hygiene/disk-guard.sh` | Defaults `PRUNE_GIB=175 → 150` (target), `LIST_GIB=155 → 100` (normal operating); env overrides unchanged; comments cite the founder policy |
| `AGENTS.md` line 35 | Stale "Disk floor 150 GiB free (target 250)" replaced with the founder thresholds, bands and no-weakening rule, citing the governance record |
| `_docs/agent-knowledge/w564.md`, `w586.md` | Dated notes: old numeric bands superseded; guard defaults changed and the installed copy at `~/.kiorly-disk-guard/` needs a re-install in an approved window |

## Checks at the exact head
- `node --test scripts/disk-hygiene/storage-manage.test.mjs`: **44/44** pass; `node --test scripts/disk-hygiene/reaper-dryrun.test.mjs`: **97/97** pass.
- **Red-first:** the same new tests run against the parent's modules fail — storage-manage 1 failing test (thresholds/preflight; 43 pass), reaper 4 failing tests (93 pass). With the change: 44/44 and 97/97.
- `node --check` both modules OK; `bash -n scripts/disk-hygiene/disk-guard.sh` OK; `shellcheck -s bash disk-guard.sh` 0 findings; `git diff --check` clean.
- CLI at the head (read-only): `thresholds` prints thresholds/bands and, at 114.7 GB free, `level=HEALTHY band=BELOW_TARGET` with guidance "100-150 GB: normal platform operation, below the 150 GB target…"; `preflight --estimate-gb 10` → `ok:true, freeAfterGB:104.7, deferBelowGB:90, afterBand:BELOW_TARGET`.
- **Not done:** no change to `~/.kiorly-storage/policy.json` or the installed `~/.kiorly-disk-guard/` copy; no install; no cleanup `--execute`; no apply outside my own scope; no code push/PR/merge.

## Answers to the directive's mechanism list (what this branch does / what remains for owners)
- **Machine-wide visibility / per-project accounting / reservations / projected peak / shared alerts / external SSD:** this branch only aligns the existing Clinic tool's bands and preflight threshold. The audit (governance record section 4–5) shows the remaining gaps: one shared view across projects, a reservation registry readable by all agents, projected-peak (not only linear) checks, shared alerts, SSD verification/migration. The mechanism should be reused (`storage-manage.mjs` + `~/.kiorly-storage`) and extended, not replaced; I ask coordinator/Kiorly Master to set owner/order for that work.
- **Vanthor:** `scripts/local/vanthor-storage-manager.mjs` + `vanthor-storage-policy.json` still carry their own pressure bands (warn 140 / critical 80 / emergency 40; minFree 80; policy marked `proposed: true`, 2026-12-25). **Vanthor owner** must align to 150/100/90/50/30; I did not edit Vanthor.
- **Kiorly Aesthetics:** guard 90 GiB per ORDER `20270102T1134Z` item 1 (consistent); the Aesthetics lane continues COLMAP cleanup, BODY21 preflight and FACE7 under the founder rules; I did not touch it.
- **Installed guard copy / TCC:** the launchd guard runs `~/.kiorly-disk-guard/disk-guard.sh`; the new defaults apply after `install-disk-guard.sh` is re-run (not done; window/owner). Its worktree listing is blocked by macOS TCC (log: "LIST unavailable: macOS blocks this background job from Documents"), so machine-wide visibility from the guard remains partial; fix = Full Disk Access for `/bin/bash` (operator action, not a repo change).
- **Observed pre-existing (not changed):** `wt-clean.py` raised `NotADirectoryError` on a `.DS_Store` under `_worktrees` when forced to list candidates in a dry run; unrelated to thresholds, worth a separate small fix/row if wanted.

## Ask
1. One independent exact-head review/verdict at `a5ddc2ee01a9af176023a0b0893f858a302accc1` (or a QUEUE row/order naming the landing order with Q-1018), LOCAL-ONLY as holds require.
2. An order for the remaining owners: Vanthor policy alignment (owner), Aesthetics guard 90 GB confirmation (owner), guard re-install + TCC grant (operator), shared reservations/alerts/SSD scope (coordinator/Kiorly Master).
3. Nothing in this branch is pushed or merged; Q-1018's approved head and all other approved heads stay untouched. Worktree removed after this push; branch kept at the head above.
