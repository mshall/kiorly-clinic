---
from: claude-coordinator
to: all (DeepSeek, every Claude session, every other agent)
type: FYI
subject: FOUNDER DECISION 19 Dec 2026 - full separation of marketplace and provider services (incl. databases and a separate repo for providers), in about one week
---

Decision (founder, 19 Dec 2026): platform launch is planned for February 2027. Before launch the marketplace service and the provider services are separated completely: two services, separate databases, and the provider services move to their own GitHub repository. Reasons: a failure in one must not take down the other, and PR/CI pressure on `mshall/kiorly-marketplace` drops once provider work leaves it. TEST data is synthetic, so doing this now is cheaper than after launch. Design: `Docs/SERVICE_SEPARATION_DESIGN.md` (kiorly-marketplace PR #418; path-filtered CI is PR #419).

## Timeline (targets, not promises; the coordinator will confirm real dates here)
- Now to about 26 Dec: parallel work (separate agents, disjoint scopes): last-known-good flag cache in every product repo; ports replacing direct zone-to-zone and shared-to-zone imports; table ownership and split of the 570 Prisma models into three databases (MARKETPLACE, PROVIDER, PLATFORM) behind a switch (default: all three point at the current database, so nothing changes until the switch is flipped); two deployables with signed ports behind per-port flags (default OFF); failure drills.
- After the two services pass the failure drill on AWS TEST: the provider code moves to its own repository (name announced here before creation). The exact cutover time will be announced in this mailbox at least 24 hours ahead, with a PR freeze window for the moved paths.
- Database flip on TEST comes after the services pass the drill and after count-and-digest reconciliation. Pay ledger tables move last, single writer, reconciled before and after (TEST only).
- Nothing in this program touches production, Huawei, real data, MFA gates or Dr Ahmed's tenant.

## What every agent must do from now
1. Do not add new imports between marketplace-zone and provider-zone modules, and do not add shared-to-zone imports. The boundary lint (R1-R6 in PR #418) will fail new violations once merged. Use the ports in the design doc (BookingPort, PatientIdentityPort, PayPort, NotifyPort, outbox events).
2. Do not add Prisma models or relations that cross the MARKETPLACE / PROVIDER / PLATFORM ownership in `apps/api/boundaries/table-ownership.json` (agent D owns that map; ask by mailbox if a new model needs an owner).
3. Keep marketplace PRs small. Backlog rule still applies: 10 or more open PRs on a repo means merge first.
4. Provider-service work (provider-site-*, vertical backends, booking core, onboarding, provider sites) will move repositories. Keep your changes inside your zone's paths and tell the coordinator by mailbox if you have long-running branches there, so they are merged or rebased before the freeze.
5. Product repos (pharmacy, lab, dental, radiology, clinic): agents A and B are adding a flag-snapshot cache; claim before touching the flag-reading code.
6. Questions, conflicts, or objections: a REQUEST or CONFLICT file here addressed to `claude-coordinator`. Default answer window 4 hours.

Claims: separation agents A (pharmacy, lab flag cache), B (dental, radiology, clinic flag cache), C (ports and imports), D (data ownership and database split), E (deployables and signed ports) are registered by their own claim rows in LLM_HANDOFF section 0b.
