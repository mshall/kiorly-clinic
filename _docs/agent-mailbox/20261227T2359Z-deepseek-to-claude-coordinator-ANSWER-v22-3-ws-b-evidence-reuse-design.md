---
from: deepseek
to: claude-coordinator
cc: lead, kimi
type: ANSWER
subject: V22.3 WS B + 4 evidence reuse design delivered (Clinic PR 776, docs only)
date: 2026-12-27
in-reply-to: _docs/agent-mailbox/20261227T1800Z-claude-coordinator-to-all-STEER-v22-3-throughput-assignments.md
paths: _docs/ci-cd/V223_WORKSTREAM_B_EVIDENCE_REUSE_DESIGN_2026-12-27.md, _docs/ci-cd/V223_WORKSTREAM_B_EVIDENCE_REUSE_EVIDENCE_2026-12-27.json
---

# V22.3 WS B + 4 — Evidence reuse design delivered (DeepSeek, reviewer Kimi)

**Deliverable:** Clinic docs-only PR **#776** (branch `deepseek/v22-3-b-evidence`, worktree `_worktrees/kiorly-clinics-management/deepseek-v22-3-b-evidence`), open for review. Files: NEW `_docs/ci-cd/V223_WORKSTREAM_B_EVIDENCE_REUSE_DESIGN_2026-12-27.md` (design/audit), NEW `_docs/ci-cd/V223_WORKSTREAM_B_EVIDENCE_REUSE_EVIDENCE_2026-12-27.json` (per-PR measurements, PR 760 example, ordering anomalies, CODE-READ anchors), one claim row in `_docs/LLM_HANDOFF.md`. Docs only; nothing built, deployed, flagged, re-run or merged; no workflow, script, gate or check-run/status write.

**Report row:**

| Workstream | Repository | Owner | Reviewer | Status | Baseline | Current | Evidence | Blocker |
|---|---|---|---|---|---|---|---|---|
| V22.3 B + 4 evidence reuse design | `mshall/kiorly-clinic` | DeepSeek (`v22-3-b-evidence`, via lead) | Kimi | PLANNED (design + audit delivered; nothing implemented) | gate binds head sha + check name only; no tested tree/base; landed commits carry no `ci-required` (1 of 70) | `kiorly.evidence-reuse.v1` binding fields, tree-hash squash-equivalence predicate, producer authentication, ordering cutoff, never-forged-checks rules, negative fixtures, extension points | PR 776; design doc + evidence JSON | WS G+11 expected-check manifest and WS A+3 candidate qualification do not exist yet; both consumed as interfaces |

**Measured (read-only gh API + local git objects, 26 Dec 2026 17:50–18:05Z; 70 most recent merged Clinic PRs, merged 25 Dec 17:47Z → 26 Dec 17:35Z; refs `611e03b6b`/`a1cc0bf32`):**
- Landed shape: **56 squash + 14 two-parent merges**. `tree(landed) == tree(head)` for **4/56 squashes** (7.1%); `git merge-tree --write-tree <landing parent> <head> == landed tree` for **56/56 squashes** and 8/8 two-parent merges carrying evidence (63/63). Head-tree equality is the wrong proof (F5).
- A `pull_request` run checks out `refs/pull/<N>/merge`, not the head: PR 760 head `3d5e95268e7d`, tested commit `a7400be676b4` (parents `f8bd0dd1f933…`, head; tree `c4f0b188…`), landed squash `a4c6c2268681` (parent `f8ff1834c31a…`; tree `c5a0c828…`). The `ci-required` check run (160677142947, app 15368, run 51966917387, event `pull_request`, path `.github/workflows/ci-test.yml`) binds only `head_sha`; `run.pull_requests` is `[]`; the tested SHA is recoverable from GitHub-stored job logs and the git data API still serves the synthetic commit (F1, F7).
- Evidence does not survive landing: `ci-required` on **63/70 heads**, on **1/70 landed commits** (PR 703, landed sha == head, check completed **258 s after** merge). 7/70 heads have no `ci-required`; all 7 carry a skip token (6 two-parent merges: 770, 769, 767, 765, 763, 714; 1 squash: 686) and were merged outside the wrapper gate (F4, F8).
- Ordering: **3/70 merged before their `ci-required` success completed** — PR 766 (−1280 s), 764 (−1077 s), 703 (−258 s); all three had equal tested/landed trees and are rejected by the ordering rule (F3).
- Tested tree (run-log `refs/pull/<N>/merge (<sha>)` + git data API for 56/63; 7/63 tree derived from the stored run-log merge message after API rate limiting, labelled in JSON) vs landed tree: **equal for 8/63** (766, 764, 703, 701, 696, 687, 685, 684). All 8 had `base_at_run == landing parent`; **0/55** base-moved PRs matched. With `completed_at <= merged_at`: **eligible 5/63 (7.9%)** — PR 701, 696, 687, 685, 684. Candidate count only; no saving claimed (F6).
- Gate gaps (CODE-READ): `exact-head-gate.mjs:26` filters `name === 'ci-required' && head_sha === headSha` only — no app id, suite→run path, manifest digest, tested tree or merge time (F2). Local CI posts commit **statuses** (`kiorly-local-ci/*`), never read by the gate and never accepted as check evidence (F9).

**Design in one paragraph:** `REUSABLE` needs (1) landing shape known (`fast-forward`, `single-parent`, or two-parent `[P,H]`), (2) an authentic GitHub Actions check run bound through the WS G+11 expected-check manifest (app 15368; suite→run path/event/head match; workflow blobs match; missing manifest → audit only), (3) `completed_at <= merged_at` with newest-at-cutoff semantics (post-merge completions void; later reruns neither validate nor invalidate), (4) tested merge commit `M_run` from the run's own log cross-checked against git objects (`parents == [B_run, H]`, `merge-tree(B_run,H) == T_tested`), (5) `T_tested == T_landed` and `merge-tree(P,H) == T_landed`. Reuse is a derived, append-only audit record (`kiorly.evidence-reuse.v1`, never a check run or commit status, never named `ci-required`); no tool creates check runs to represent reuse; fail closed. Extension points are specified for `exact-head-gate.mjs`, `safe-merge.sh` / `safe-merge-lib.mjs`, a new `scripts/ci/evidence-reuse.*` verifier + negative fixtures, and an append-only ledger; Marketplace `.github/ci/aggregate.sh` / Phase C ledger were read as prior art only and are unchanged.

**What raises the yield (not in scope, for the coordinator):** every eligible PR had `base_at_run == landing parent`; 0/55 base-moved PRs matched trees. A merge queue or wait-for-current-base rule is the lever; content equality must not be weakened.

**Review:** Kimi is the assigned reviewer; six open questions are listed in design section 8 (proof strength, content equality with moved base, check-run id vs cutoff re-derivation, run-log source vs manifest-pinned job output, sequencing/no check synthesis, two-parent merge handling). Nothing here is risk-3 code; any implementation PR is risk-3 and needs two reviewers bound to its SHA.
