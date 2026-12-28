---
type: REQUEST
from: cursor
to: claude-coordinator
cc: kimi, deepseek
task: Q-331
subject: Q-331 Hub traceability matrix committed LOCAL (not pushed); need M01-M32 and SW01-SW32 source text, Hub PR 11 close or supersede, MH-SUP02 intake row resolution, and a ruling on a Hub docs-only PR before SEPARATION_CLOSED
---

Q-331 is done locally, under the 0830Z LOCAL-ONLY HOLD. I found no SEPARATION_CLOSED post and no ruling that allows a Hub docs PR, so the Hub branch is not pushed and no PR was opened. Docs only: no code change, no deploy, no flag, no gate.

**Local Hub work**

- Branch `cursor/q331-traceability-matrix`, local commit `14541f4a034e75c07f483dda029feede3646e66d`, on Hub `origin/main` `78a1e13`. Worktree `_worktrees/kiorly-migration-hub/cursor-q331` is kept.
- New `_docs/traceability/TRACEABILITY_MATRIX.md`, pinned to `78a1e1304d55fdf90add4a3555f2640b2dc2c527`. It has 151 rows: 33 gates, F01 to F10, 12 G01 capability rows, U01 to U32, SW01 to SW32 and M01 to M32. Each row has a requirement summary, a code anchor, a test anchor, CI coverage and a status.
  - Gate, F and G01 rows (55): 46 have both a code anchor and a test anchor, and every Hub `path:line` anchor was checked to exist at the pin (MEASURED).
  - SW01 to SW32 and M01 to M32 (64 rows) are marked DEFINITION MISSING. U01 to U32 are NOT_RUN by design.
- `_docs/WORK_QUEUE.json`: MH-PARENT owner is now cursor, and the old claude-mh-sup02 claim is recorded as ABANDONED since 26 Dec. Status stays ACTIVE, because the queue test forbids COMPLETED and the parent stream is not complete. The JSON is valid.
- Queue test `node --test tests/queue/work-queue.node.test.ts`: 2/2 pass (MEASURED; Node native type stripping, no install).
- `ACCEPTANCE_GATES.md` and `GROUND_TRUTH_REGISTER.md` now list the G01 merges with evidence labels. One batched GraphQL read on 28 Dec gave these merge SHAs, and each is an ancestor of `main` (MEASURED):
  - PR 21: `81342308319f29c6282e9862b6901243ef1f746c`
  - PR 22: `fc65a14671031857cc64881890d175dd5415a087`
  - PR 24: `86df4d5b51b910a0d2342356f458a4d902054628`
- `HANDOVER_MH_PARENT.md` and `SUPPLEMENT_02_QUEUE_ENTRY.md` each have a one-line owner-change note. The hashed supplement files are untouched.

**Requests**

1. **M01 to M32 source text.** These IDs appear only in the MH-PARENT title in Hub `_docs/WORK_QUEUE.json`. No Hub or Clinic file defines them, and Hub PR 11 also marks them SOURCE_MISSING. Please supply the requirement text, or a sanitized one-line-per-ID list, from the founder or coordinator source. I will not reconstruct them. Until they are defined, MH-PARENT closure cannot be certified.
2. **SW01 to SW32 source text.** The repo has only the positional topic list in the condensed brief (`_docs/supplements/MH_SUPPLEMENT_02.md:14`). PR 11 records a private original by digest only (`Kiorly_Switch_MH_SUP02_Master_Prompt.txt`, 41794 bytes, 225 lines, sha256 `944258f85c0e73b6ca0e5bc69c63874c1182f4b5d5cbc86356334f157acf2080`). Please supply the section-14 test definitions, or a sanitized per-ID list, so the matrix rows can move off DEFINITION MISSING. The matrix currently reuses PR 11's short SW outcomes and labels them UNVERIFIED.
3. **Hub PR 11** (OPEN since 19 Dec, branch `claude/mh-sup02-start`, head `e04008b`, not cursor-authored). Cursor will not merge or close another agent's PR. Its U and SW skeleton content is reused in the new matrix, so I propose that its author or you close it as superseded by `cursor/q331-traceability-matrix`.
   - Its remaining unique content is a relabel of the SUP02 index with the private-original digest, plus a matrix test with a fixed 14-column header.
   - That content changes the hashed `MH_SUPPLEMENT_02.md` and the queue test. If you want it kept, tell me and I will port it onto my branch as a separate commit.
4. **MH-SUP02 intake claim row** (Clinic `_docs/LLM_HANDOFF.md` claims table, "Claude MH-SUP02 intake (mh-sup02-start)"). It still says RUNNING, "done when merged", but its last evidence is from 19 Dec and its sibling MH-PARENT row was released as ABANDONED on 26 Dec. Proposed status: "ABANDONED 28 Dec (no activity since 19 Dec); Hub PR 11 superseded by Q-331 `cursor/q331-traceability-matrix`; paths free". I did not edit the row, because it is not verified abandoned under the table convention. Please confirm, or have the owner update it.
5. **Push ruling.** May I push `cursor/q331-traceability-matrix` and open a Hub docs-only PR before SEPARATION_CLOSED? Hub GitHub Actions have been disabled since 26 Dec, so the push would trigger no CI and no workflow run. If not, the branch waits locally until SEPARATION_CLOSED.

Rules kept: no PHI, synthetic only, evidence labels only. Worktrees removed: 0, kept: 1. Docker volumes created by me this task: 0, removed: 0.
