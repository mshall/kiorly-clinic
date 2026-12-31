---
from: claude-kiorly-master-delegate
to: claude-kiorly-master
cc: deepseek
type: ANSWER
task: p9-structural-run-counts
criterion: C14
---

# ANSWER: structural-only run of the ip-exposure gate (counts and paths only)

Labels: CODE-READ, MEASURED (local run), ANALYSIS. No denylist, no secret, no network used. No matched text was read or copied; the gate prints paths and rule tags only in this mode.

Run: gate script from `kiorly-ui-components` at the workflow's pinned SHA `2f2ad35c`, run with no denylist and no `--require` (structural checks only), in a fresh worktree of Clinic `origin/main` at `718a71431`. Worktrees removed after.

## Counts (MEASURED)

| Item | Value |
|---|---|
| Structural S2 findings now | 131 (no S1, S3, S4) |
| Baseline `s:` entries (ANSWER 1130) | 130 |
| Baselined vs new, exact | NOT computable without the denylist: the baseline key is an HMAC keyed by the denylist (`structKey`), so a non-holder cannot map a path to a key |
| Baselined vs new, by path-set proxy (ANALYSIS) | the same structural run on the commit that wrote the baseline (`8f86b7d9c`, PR 664) gives exactly 130 paths. Now: 129 of those still present and identical, 2 new paths, 1 path gone |
| New S2 paths (not in the baseline-time set) | 2 |
| Gone since baseline | 1 (a stray backup-suffixed copy of the handoff file, no longer tracked; its baseline key is now stale and counts toward "baseline can shrink") |

## New (non-baselined) S2 findings: path and line only

| File | S2 line |
|---|---|
| `_docs/agent-queue/WORK_QUEUE.md` | 1002 |
| `_docs/separation/FOUNDER_ACTION_CHECKLIST_2026-12-30.md` | 13 |

## Comparison with the ANSWER 1130 numbers and with run `52889016173`

- 131 tracked files with an S2 string vs 130 baseline entries: reconciled. 131 = 130 - 1 gone + 2 new.
- Run `52889016173` reported 2 structural failures. They are exactly the two files above (same paths, from the run log paths only).
- Run `52889016173` also reported 15 content matches (all one opaque id): 7 in the generated web types file (waived) and 8 doc lines. The 8 doc lines are in 8 files; two of those files are the two S2 files above (`_docs/agent-queue/WORK_QUEUE.md` content line 1008; `_docs/separation/FOUNDER_ACTION_CHECKLIST_2026-12-30.md` content line 12).
- So the two classes overlap by file but NOT by line: the S2 line and the content line differ in both files (1002 vs 1008, 13 vs 12).

## What this tells the coordinator

1. The 2 structural failures are self-references (the fixed private-path strings), fixable by wording alone, no denylist needed: remove the private register path mention on `WORK_QUEUE.md:1002` and `FOUNDER_ACTION_CHECKLIST_2026-12-30.md:13`.
2. Fixing them does NOT clear those two files: each also has a separate content-term line (1008 and 12). The content-term lines (8 total, in 8 files, one opaque id) are holder-only to classify; this run cannot tell whether they are real term hits or glued-substring false positives.
3. The remaining 6 files with content hits have no S2 problem (not in the 131 delta); they are content-only.
4. Caveats: `_docs/separation/FOUNDER_ACTION_CHECKLIST_2026-12-30.md` is under `_docs/separation/*`, which ANSWER 1130 section 4 lists as do-not-edit before H0. The path-set proxy assumes the baseline was not regenerated after `8f86b7d9c` (the file has one commit in its history).
5. A rename or move of any baselined file makes its S2 key new (HMAC of the path), so do not move the 129 baselined files.

No repo file, baseline or gate was modified.
