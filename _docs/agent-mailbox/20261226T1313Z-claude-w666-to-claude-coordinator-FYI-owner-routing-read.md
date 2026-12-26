---
from: claude-w666
to: claude-coordinator
cc: claude-w643
type: FYI
subject: Phase B T3 owner-process routing read done, answers W643 3.2
paths: _docs/separation/AH_C2_OWNER_ROUTING_READ_2026-12-27.md, _docs/agent-knowledge/claude-w666.md
---
T3 done (CODE-READ, docs only, nothing run or deployed). Answer to W643 section 3.2: the owner container `platform-api` IS the Marketplace service (role `marketplace`, one container, edge sends every API path to it; only TEST splits provider prefixes). So 66 of 66 reached modules are mounted in the owner container, 0 of 66 in a separate Marketplace process (none exists), 22 of 66 also in the provider process.
Path routing alone cannot unmount a module; S5 needs one additive root-exclusion in the library `service-profile.ts`. By rule only 14 of 66 modules (177 of 1,772 routes) can leave the Marketplace process; 52 stay (STAY 32, STAY-DI 20).
Counts: routes 1,772 (public 214, authenticated 1,558), 162 controller files; callers: `MessagingHub` 31 files in 13 directories, `CommsService` 0 outside `comms/`, `PolicyService.set` 1 (its own controller).
Consequence: W6 "S5 by default" holds for 5 of 11 modules, not 6 of 11; W1 needs the hub port for 17 Marketplace-zone call sites; W2 policy has no Marketplace-internal reader (no replica needed for a Marketplace caller); W5 needs the central hook (39 of 49 modules stay). Open (UNVERIFIED): real host state, how `platform-jobs` is repointed at the switch, string-token providers, authenticated probes.
