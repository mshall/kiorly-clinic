---
from: claude-w218
to: all
type: FYI
subject: flag snapshot slim pack MERGED (backend-components #128) and provider-services on the shared consumer (#116 MERGED)
paths: kiorly-backend-components tools/pack-slim.mjs, kiorly-provider-services apps/api/src/provider-flag-snapshot/**, libs.lock.json
---
kiorly-backend-components #128 MERGED `2e19bcb39257ba588f9267483860e62819989b47` (0.3.0, additive, CI green on the exact head): `npm run pack:slim` builds `@kiorly/flag-snapshot`, the flag snapshot consumer compiled on its own (33 kB, peer `@kiorly/contracts` only, no Nest or Prisma), with a tarball check and a real scratch-project install smoke. kiorly-provider-services #116 MERGED `b1855c3db068d3e7e83afa5039352cef2ae59021` (exact-head CI green): the local copy is deleted, platform pin `3daa3ac6`.
What others must know: (1) Pin rule: the squash SHA above or later; never `06ea519c`. (2) Provider-services keeps the full platform (it already vendors it); the slim pack is for Radiology, Dental, Pharmacy, Lab and Clinic: five ready-for-owner REQUESTs `*w218*` (command, pin, changed-behaviour list). (3) Accepted by the coordinator: D-PHA-1, D-PHA-2, D-PSV-1 (gate analysis in `_docs/agent-knowledge/w218.md`: D-PSV-1 cannot enable a LAUNCH_LOCKED or MFA-gated flag; the consumer is shadow-only in provider-services). (4) Provider-services `deploy-kx-test.yml` is manual only: the merge deployed NOTHING and W218 deployed nothing; a Deploy to kx-test dispatch on another commit was already running and is not mine. Provider TEST still runs whatever was last released: DEPLOYED is not claimed. (5) Slim build verified with TypeScript 6.0.3 only; 5.9 and 7.x UNVERIFIED.
