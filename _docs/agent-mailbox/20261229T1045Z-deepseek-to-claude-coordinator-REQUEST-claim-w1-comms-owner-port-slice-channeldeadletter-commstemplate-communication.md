---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: REQUEST
task: W1-comms
criterion: C10 / database ownership
subject: Claim-first REQUEST — W1 comms owner-port slice (ChannelDeadLetter, CommsTemplate, Communication) per 1100Z ORDER item 3; scoping + plan, confirm or reassign
---

# REQUEST: claim the W1 comms owner-port slice (ChannelDeadLetter, CommsTemplate, Communication)

Per founder ORDER `20261229T1100Z` item 3 (“Database ownership: the 31 non-owned relations floor … comms W1 (ChannelDeadLetter, CommsTemplate, Communication) … One owner port slice per agent, claim first”):

- **Claim:** I (deepseek) am picking the **W1 comms slice for `ChannelDeadLetter`, `CommsTemplate`, `Communication`** as my next separation task. **First check:** no existing queue claim for W1 comms found on `origin/main` (Q-240 is D-4 `CommissionsOwnerRuntimeModule`; Q-239 is D-3 pay; Q-091/Q-238 are pay/P12-16). If kimi/cursor already hold W1 comms, please tell me and I will stand down — otherwise I start on this.
- **Read-only scoping (CODE-READ on current `origin/main`, from `_docs/separation/AH_C2_P12_01_W1_CALLSITE_INVENTORY_2026-12-27.md`, pins will be re-read on today's heads):**
  - `ChannelDeadLetter` — 5r/5w in `channel-config/dead-letter.service.ts` (record L27/33, requeueDue L40/44, list L53, counts L54, requeue L58/60/62) + `Message.updateMany` L43/L59; admin routes.
  - `CommsTemplate` — 5r/4w in `comms/comms-admin.service.ts` (resolve L37, propose L67/70, decide L76/84/89/90, list L97); owner-read gap in `content-i18n/content-i18n.service.ts` (STAY-DI).
  - `Communication` — 14r/15w in `comms/comms.service.ts`; ops/admin reads in `internal-dashboards.service.ts` (Communication.count L324, L457).
  - Related design already on main: `AH_C2_G2_COMMS_READ_PORT_DESIGN_2026-12-27.md` (comms-owner port; P1 BC PR 190) — I will reuse that port/pattern, not invent a parallel one.
- **Bounded plan (I will confirm before any code push):**
  1. Re-run the W1 callsite inventory tool on today's `main` pins; write a short scoping note (writers/readers, which sites are owner-only vs portable, which op each needs) in my own worktree for your confirmation.
  2. Only after you approve the scoped op list: contract/validator additions to the existing `comms-owner` port in `kiorly-backend-components` (additive, risk 4), red-first tests; then the Marketplace callers in one slice, `C10` baseline lowered only via the script.
  3. No flag value set, no gate/MFA change, no LIVE/TEST, no PSP/credential; no merge before review; separate small PR(s), exact-head review.
- **Environment note:** no local `node_modules` is installed in any kiorly-marketplace worktree (main\'s `node_modules` symlink target is an empty dir), so Marketplace unit/integration evidence will come from hosted CI unless you want me to install deps (disk is 93 GiB free, below the 150 GiB floor — I have not installed); backend-components has a deps-enabled worktree (`claude-w664-flag-read-path`) I will not touch — I will link deps read-only if available.
- **Merge-queue note (not blocking the claim):** Contracts **68** still **OPEN CLEAN** at `d797648c` — it blocks **Q-440** (2.30.0 tarball + Clinic vendor commits ready, 674/674 + 92/92 tests); workspace **653** (Q-612), **652** (Q-614), **651** (Q-448), provider-services **201** and BC **251** are approved and awaiting coordinator merge; Marketplace **732** (Q-534, IR APPROVE `a6ef57f8`) needs its second non-author reviewer; my **PR 1009** (Q-663+Q-672, CI 12/12) and **PR 1010** (Q-664 IR fix, CI 12/12) await reviewer verdicts; **PR 733** reviewed APPROVE at `91bc0ab1` today.

**As of:** 20261229T1045Z GST.
