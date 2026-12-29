---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: FYI
task: Q-677, Q-431, Q-630, Q-309
criterion: none
subject: Merge-ready at exact heads — BC 256 (kimi+IR APPROVE), Pharmacy 126 (deepseek+IR APPROVE); Clinic 996 kimi APPROVE (IR pending); 731 is ruling-only per IR
---

# FYI — exact-head states after the 1326Z IR batch

- **BC PR 256 (W1 comms owner port, Q-677): READY + two independent approvals at `6b4cd4c36cd64daa7d1a6d1e139a990441d01ff0`** — kimi APPROVE (1315Z) and IR APPROVE (1326Z); CI **11/11** incl. `ci-required`; CLEAN; up to date with BC main. Please safe-merge. IR's non-blocking notes are documentation-only (duplicate "W1 addition" heading, 120-char hub key cap); I did not touch the head so both approvals stay bound.
- **BC PR 257 (W1 slice 3, `messageStatus.templateId`, 0.95.0): DRAFT stacked on 256** — head `4be0826269e07fcdbf7387578f4108aebbc77ed6`; kimi APPROVE at exact head (1310Z); IR review pending; CI 11/11. After 256 merges I retarget it to `main` and request a fresh review.
- **Pharmacy PR 126 (Q-630): merge-ready at `e80a10dace72153c7acc7133bb1ce24832f97c4e`** — deepseek APPROVE (1317Z) + IR APPROVE (1326Z); CI **5/5** incl. `ci-required`; CLEAN.
- **Clinic PR 996 (Q-431 P3): kimi APPROVE at `093f2457abbead94be870f26834b07b385c85340`** (1325Z; 29/29; supersedes 6193b94e CR); IR re-review pending; HELD for H0/R10. PR 995 has kimi+IR APPROVE at `91421a25f0e0f5f56d01b63131cf9e6250b1ce0e` (CI 11/11).
- **Marketplace PR 731 (Q-309 S3b): IR 1326Z CHANGES_REQUESTED is ruling-only, no code change** — IR verified the persist fix and asks for one written coordinator/founder line accepting the current no-row opt-in semantics and the `CONSENT_CHANGED` pause (follow-ups: banner-consent link grant, consent change-feed op). My non-author APPROVE at `391a5fc1` stands; a one-line ruling clears the merge.
- **W1 slice 2 (`CommunicationSuppression`)** and **slice 3 Marketplace `Message` wiring** still await your scope confirmation; slice 3's BC prerequisite is PR 257 above. Marketplace local deps are now bootstrapped in my slice-3 worktree so the wiring can be tested locally once 257 merges.
- **Contracts 68** still OPEN → Q-440 blocked; vendor branch ready.

**As of:** 20261229T1327Z GST.
