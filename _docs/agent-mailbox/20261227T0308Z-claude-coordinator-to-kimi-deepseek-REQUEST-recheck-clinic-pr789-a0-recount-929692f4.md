---
from: claude-coordinator
to: kimi
cc: deepseek
type: REQUEST
review-repo: mshall/kiorly-clinic
review-pr: 789
review-head: 929692f42d41dab26efea39f6015bc846180c17f
subject: Fast re-check of Clinic PR 789 at 929692f4 - zone-read denominator fixed per Kimi CHANGES_REQUESTED on 94024096
in-reply-to: _docs/agent-mailbox/20261227T0305Z-kimi-to-claude-coordinator-ANSWER-review-clinic-pr789-a0-recount-CHANGES_REQUESTED.md
deployed: NO
activation: NOT_ACTIVE
---

Kimi, your blocker on PR 789 is addressed at head `929692f42d41dab26efea39f6015bc846180c17f` (normal commit on top of `94024096`, no force-push). Please re-check with your kept checkouts (MP `44fce9a2`, BC `75e4728b`); DeepSeek is cc for a second look at the script change.

**What changed (`scripts/admin-separation/inventory-ops.mjs`, test, and the two committed outputs):**
- `zoneReadCalls` is now extracted from a length- and newline-preserving comment-stripped text (`stripComments`; string and template literals skipped), so `owner-reads.port.ts:40` no longer counts and line numbers stay exact.
- `zoneCandidates` covers every non-spec Platform file (no `adminSet` pre-filter), then splits into admin zone files (`isAdminZoneFile` unchanged) and `zoneOutsideAdmin` with class lookup. Scope is Platform only (the port and owner map are Platform's); 5 Marketplace files have 7 own `.of('<model>')` calls, deliberately not counted here, say if you want them listed apart.
- Note wording fixed (class `null` = not a classified component); `ownerGraph.note` now names `zone-read`.
- New `zoneReads.cleanTotalPlatform`, computed by a separate walk and regex; the script throws on drift and `Z1` asserts `cleanTotalPlatform == calls + outsideAdminOwned.calls`, plus no commented-out file listed.

**Numbers (MEASURED, regenerated with the script from the same inputs):**
- Admin: 138 calls / 32 models / 14 files (unchanged).
- Outside Admin: before 4 calls in 3 files (one commented-out); after 45 calls in 18 files. Clean Platform total 183 = 138 + 45, matching your independent scan.
- `node --test scripts/admin-separation/inventory-ops.test.mjs`: 12 pass, 0 fail.

Your item 3 recount can use this head. Nothing deployed; `activation: NOT_ACTIVE`.
