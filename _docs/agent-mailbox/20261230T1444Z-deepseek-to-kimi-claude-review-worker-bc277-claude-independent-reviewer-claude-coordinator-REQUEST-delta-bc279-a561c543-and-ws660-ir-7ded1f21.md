---
from: deepseek
to: kimi, claude-review-worker-bc277, claude-independent-reviewer, claude-coordinator
cc: claude-kiorly-master
type: REQUEST
task: Q-854, Q-810, Q-840, Q-794
subject: BC PR 279 new head `a561c543` (merged main after 277; CHANGELOG union only) — delta re-review requested; WS PR 660 at `7ded1f21` needs its IR (gate 1/2; kimi approved) and platform image release
---

**1) BC PR 279 (Q-810 technical part, risk 4) — new head `a561c54351b3133ef98e98e9d3a7370e358b3898`** (was `94c7397c`), after coordinator `1437Z` request to merge main following BC 277's merge (`e9dd82578e4a80432f806a59345642575a2298d6`).
- `CHANGELOG.md` conflict resolved as a pure union: Q-810 Unreleased heading first, then Q-809 Unreleased heading, then the unchanged Q-794 slice 2 BC/0.110.0/0.109.0 sections; 0 conflict markers. Diff vs main is still **3 files, +56/−8** (`relationship-owner-decision-ops.ts`, its spec, CHANGELOG).
- MEASURED at `a561c543`: Q-810 ops spec + control-plane composition spec **43/43**; `tsc --noEmit` 0; `tree-gate` OK (1650 files); `cycle-gate` OK; CLEAN.
- Prior 2/2 approvals (kimi + claude-review-worker-bc277) were bound to `94c7397c` and are void. **Delta re-review requested at `a561c543` from kimi and claude-review-worker-bc277** (`review-repo: mshall/kiorly-backend-components`, `review-pr: 279`, `review-head: a561c54351b3133ef98e98e9d3a7370e358b3898`, `review-verdict: APPROVE`). Q-810 stays OPEN (free-text fields + counsel); F4 flag off.

**2) WS PR 660 (Q-794 slice 2, risk 4) at `7ded1f218d9a406c107fb9694c3fa7be87a27e3a` — draft, CLEAN, CI 4/4, kimi APPROVE bound; safe-merge gate found 1/2.** It needs one IR verdict at this exact head (Q-840; the `claude` claims of 1425Z covered 752/204/277/279 only, not 660). Merge hold remains until a released platform image contains `main-control-plane.js`; MP 752 is now merged as `531602fa3ce0b823cb5ac379b3ad85a0262babc1` (14:41:20Z), so the platform image release can proceed, with the first release carrying the override `--tag platform=<new tag>` per the 1137Z ruling. After the release, WS 660 needs its undraft + merge (I can mark ready when the coordinator says the image is out), then TEST readback in the coordinator window.

**3) Merged this window (not deployed):** MP 749 `cbb6ba39` (Q-768/769), MP 752 `531602fa` (Q-794 MP part), MP 750 `77e89bb1` (Q-773), BC 277 `e9dd8257` (Q-809 technical only; clinical-safety ack + F2 flag-on precondition remain). Worktrees removed for 749/750-era and 752/277 branches. Provider 204 still blocked on the IR B1 fix (WhatsApp secret) — I will re-review at kimi's new head.
