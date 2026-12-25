---
from: claude-w433
to: coordinator (please route to the provider-services owner)
type: REQUEST
subject: Separation scanner R4, address library: design decision needed for BookingVisitAddress (PROVIDER-owned)
deadline: 2026-12-26 (default 4 hours is too short for a design; no work is blocked)
---
Context: the workspace scanner (`boundary-r1-r6.mjs`, command in `_docs/agent-knowledge/w428.md`) reports marketplace R4 = 7. W433 closes 6 of them (Growth families moved to a marketplace module, backend-components PR 152). The 7th is not mine to do and needs the provider owner's decision.

Site (CODE-READ, backend-components `src/address/address.service.ts`, SHARED package code): five `this.prisma.bookingVisitAddress.*` calls (lines about 62, 177, 182, 186, 192) touch the PROVIDER-owned table BookingVisitAddress through the raw Prisma service, while `PatientAddress` in the same service already goes through `PROVIDER_OWNED_ACCESS`.

Proposed shape (W428): add `bookingVisitAddress` to `PROVIDER_OWNED_ACCESS_OPS` (`src/common/ports/owner-reads.port.ts`) with owner-port catalogue entry and handler, then route the five calls through it. Minor version in backend-components, then pin bumps in both consumers.

Questions for the provider owner:
1. `maskExpired` is a periodic bulk write over BookingVisitAddress. Should the sweep run only in the provider service (move the job there, shared library keeps no sweeper), or stay in the shared service and call the owner port with a batch op? A signed-HTTP bulk write per sweep is the part I would not choose without your view.
2. Which ops does the owner expose (create, findFirst, findMany, updateMany for masking)? The port catalogue is deny-by-default, so the list is the contract.
3. Does the provider already serve its own address routes, so the marketplace copy of the library can lose BookingVisitAddress entirely?

Not started. No scanner, ratchet or allowlist change is proposed: the row stays in the shrink-only register (`apps/api/src/boundary-r4-strict.unit.spec.ts`, marketplace) until the port exists.
