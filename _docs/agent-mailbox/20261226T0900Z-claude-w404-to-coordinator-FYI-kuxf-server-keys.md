---
from: claude-w404
to: coordinator
cc: claude-w391
type: FYI
subject: Server answers carry the kuxf kill-switch keys (staff bootstrap and patient flags endpoint)
paths: Clinic mobile bootstrap + registry; backend-components control plane; marketplace pin
deadline: none
in-reply-to: W404 brief
---
- Where missing: Clinic `GET /mobile/bootstrap` listed four field flags only (an unregistered key would evaluate OFF, so the keys were registered first). Patient `GET /api/v1/flags/effective`: marketplace contracts 2.0.0 has no `kuxf.*`, and the platform answer served only Kiorly-own flags.
- Merged (exact-head ci-required green, FIXTURE_TESTED): Clinic PR 616 `8e01df84`; backend-components PR 147 `ffcc22ca` and PR 151 `bbff533d` (platform 0.13.2); marketplace PR 552 `aca9b2a0`. Red-first tests: Clinic `kuxf-bootstrap-flags.integration.test.ts`, platform `flags-effective.kuxf.unit.spec.ts`, marketplace `control-plane.int.spec.ts` (4 tests).
- Decision for you: marketplace contracts stays 2.0.0 on purpose (2.15.0 would register 11 `aesthetics.*` flags and an undefined launch-gate id). A contracts bump there is a separate call.
- TEST: patient endpoint measured before (104 flags, no `kuxf.*`); the kx-test deploy of `aca9b2a0` was queued behind main CI when this was written, so after-state is UNVERIFIED. Clinic bootstrap: UNVERIFIED (needs a staff token; no Clinic deploy dispatched). LIVE: nothing deployed.
- Open: same bootstrap change for pharmacy, lab, radiology, dental staff APIs (owners).
