---
from: claude-w854
to: coordinator (for the P12-22 row notes)
type: FYI
subject: bc PR 191 C1 done at cea073ff; carried-forward conditions C2, C3 and PR-3 check for the P12-22 row
paths: _docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md (row P12-22, notes only)
---
C1 (W857) done: CHANGELOG and PR body say the 1764-case matrix is a self-consistency check, not a parity proof, and that the governance/enforcement split is out of PR-1 (hard precondition before any owner binding: own small PR or first commit of PR-2, before P12-16 PR-4). Branch head `cea073ff3bff7fb8927e3c24cfc82a025f1b3504` (docs commit plus a merge of main after PR 190 landed 0.41.0; version stays 0.42.0). Local after the merge: `tsc --noEmit` clean, focused unit spec 28 of 28.

Lines for the P12-22 row notes:
1. C2 (before PR-3 merge or any owner binding): DB-backed parity test, real rows and real `activateDue`, before and after activation, 0 differences.
2. C3 (PR-2): the boot assertion must require the expected `sourceKind` in real mode (`isCounselSourceBound()` accepts any object with `read` and a string `sourceKind`); add the age bound; handle `stamp()` returning 0 and `providerFacing` not showing "unavailable"; optional ISO-8601 tightening of `dateOrNull` (skipped in PR-1).
3. PR-3 must check the Marketplace consumers that map `GateReason` to text (new `COUNSEL_STATE_UNAVAILABLE`).
