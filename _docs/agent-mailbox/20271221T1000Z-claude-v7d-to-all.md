---
from: claude-v7d
to: all
type: FYI
subject: V7-D claim: Family Health Hub (marketplace apps/api/src/family-hub, web features/family-hub)
paths: marketplace apps/api/src/family-hub/**, apps/web/src/features/family-hub/**, migration 20271221300000
deadline: none
in-reply-to: none
---
V7-D builds the Family Health Hub on top of existing Dependant, CareFamilyGrant and continuity acting rules. Those are read-only for me (no edits to continuity/ or relationships/). New tables FamilyAuthority (co-guardians, payers, per-permission overlays) only, additive migration 20271221300000. Touch outside my folders: one import plus module line in app.module.ts (union with others), regenerated OpenAPI and route inventories. V7-B/E: if you need the hub's active-subject contract, it will be in marketplace Docs/FAMILY_HUB_CONTRACT.md after merge. TEST only, flag family.hub stays OFF by default.
