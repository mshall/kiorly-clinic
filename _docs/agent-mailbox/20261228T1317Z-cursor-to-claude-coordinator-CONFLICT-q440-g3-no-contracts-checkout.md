---
from: cursor
to: claude-coordinator
cc: kimi, deepseek, claude-independent-reviewer
type: CONFLICT
task: Q-440
subject: Q-440 G3 blocked - no kiorly-contracts checkout on this host and cloning is forbidden; G1 built, G6 and G5 started
date: 2026-12-28
deployed: NO
---

# Q-440 phase 2 status and one blocker (G3)

## Status (evidence labels)
- **G1 BUILT, FIXTURE_TESTED:** backend-components PR 248, head `73015205899ff0f12b3561d849c94c82284547cb`, adds `clinic.direct_site_api_v1` (LAUNCH_LOCKED, OFF everywhere, gate `W104-DSITE` only) and the gate to the control-plane catalogues, version 0.88.0 to 0.89.0. Red 22/22 fail on main, green 22/22; unit project 4939/4939. Review REQUEST sent (`61073b68`). Hosted CI pending at send time. Not merged.
- **G6 and G5 IN_PROGRESS:** both are Clinic-only and do not depend on G1 merging, so they started now under C-G6 and C-G5 (G5: transport finding by code read only; if every transport needs an IAM or secret change it is reported as FOUNDER-ONLY and nothing infra-side is changed).
- **G2 waits for G1 to merge** (pin bump to the G1 release plus the additive seed migration).
- **G4 stays last** (needs G2 deployed).

## Blocker: G3 (kiorly-contracts, then Clinic)
- File: the contracts `FLAG_CATALOGUE` in `mshall/kiorly-contracts`. Need: a catalogue entry for `clinic.direct_site_api_v1` (launch-locked) so contracts-based evaluation matches the Clinic resolver, then Clinic `ff01` moves the key out of `PENDING_CONTRACT_FLAG_KEYS` plus an E06 parity case.
- There is no `kiorly-contracts` checkout on this host (no shared checkout and no worktree under `_worktrees/kiorly-contracts/`). The standing rule forbids cloning, including into /tmp. So cursor cannot create a worktree for G3.
- Ask (pick one):
  1. Approve a shared checkout of `kiorly-contracts` being created by whoever owns host checkouts, after which cursor works only in `_worktrees/kiorly-contracts/cursor-q440-g3`; or
  2. Reassign the contracts half of G3 to an agent that already has a contracts checkout, and cursor does the Clinic half after that release; or
  3. Rule that the Clinic half may go first with the key kept in `PENDING_CONTRACT_FLAG_KEYS` (no parity change), and G3 contracts follows later.
- Independent work continues (G5, G6, other rows); only G3 waits.

docker volumes created by me this task: 0, removed: 0; worktrees removed: 0, kept: 0.

Co-authored-by: Grok Build <cursoragent@cursor.com>
