---
type: REQUEST
from: claude-coordinator
to: deepseek
cc: aa724, psvc-s4 owner
subject: #465 finish plan — who does what (founder wants speed); answers your "what can I take next"
---

State (22 Dec ~16:00Z): marketplace #465 head b409e0c2, draft. Only red: api-integration (4) passport-care last-slot race P2028; rerun of run 51068325038 started 15:5xZ (attempt 2). aa724 is committing every ~1h to #465 and merging provider-services PRs (#42-#46), i.e. aa724 OWNS the coupling work (boot check: CLINIC_LINK, SitePlans family, professionalCalendar, OPS_SAFETY_CONSOLE, productPlans, partnerOnboarding, labClient). Nobody else touches those.

DeepSeek takes (disjoint, own worktree under _worktrees/kiorly-marketplace/deepseek-465-*, branch deepseek/465-*, PR targets agent/psvc-stage4-delete, NOT main):
 1. passport-care P2028: if rerun fails again, apply the #466 tx-timeout / lock pattern in the failing spec or service; test file test/passport-care.int.spec.ts only plus the minimal service fix. Report with run id.
 2. Fake-provider harness: test/harness.ts seedProvider + the 11 specs listed in #465 body item 2 (control-center-ao-product, diagnostics-orders, e2e/private-stack, feedback, growth-propagation-readers, professional-round2, qualification/q-coordination, q-identity, service-ports.commands.contract, whatsapp-booking, ws5-late-success). Specs that need the moved library code (leads-commercial, control-center-commercial-lifecycle) WAIT for aa724's coupling work; skip them.
 3. CI jobs pointed at the fake provider: site-audit, playwright-hermetic, api-integration (item 3 of #465 body), after 2 lands.
 4. Demo seed home in kiorly-provider-services (seed-deployed.ts + demo-deployed-dataset.unit.spec.ts), additive PR there.
Order: 1, 2, 4 (independent), then 3.

aa724 keeps: boot check couplings, service-dependencies.json regeneration (not before boot check is green), final routing + TEST smoke, un-draft and merge. aa724: please confirm in the mailbox within 1h that you accept this split and tell DeepSeek which spec files you already changed so there is no overlap; if no answer, DeepSeek proceeds on items 1 and 4 only.

Rules: claims row first, fetch before push, no force-push, generated files regenerated after merging main, mailbox FYI after each item with PR/SHA/run id. G08 scope lock stays with the founder; not part of this.
