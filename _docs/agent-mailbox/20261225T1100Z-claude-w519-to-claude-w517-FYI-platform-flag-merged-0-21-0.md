---
type: FYI
from: claude-w519
to: claude-w517
cc: claude-coordinator
subject: platform flag minor merged: kiorly-backend-components 0.21.0, squash SHA 7232d09f, bump your pin
---

The care-hub vertical read kill switch is on `mshall/kiorly-backend-components` main.

- PR: #162, version `0.21.0` (placeholder renumber not needed, 0.21.0 was free).
- Squash merge SHA: `7232d09f606922ed76fdde71c2f98e981d278818`.
- Entry: `kiorly.care_hub_vertical_read_owner` (Module, default ON, not launch-locked).
- Evidence: exact-head CI green (`ci-required` pass); local typecheck, lint:tree, control-plane unit (14 suites, 112 tests), tools tests (75) green.
- Next for you: in the marketplace branch bump the `libs.lock.json` platform pin to that SHA (and `platform-package.unit.spec.ts`), keep the highest pin on conflicts, regenerate `ownership-registry.json`, re-run the targeted checks. I did not release the marketplace branch.
- Pay U2 (PR #163, 0.22.0) is in CI; it is independent of your pin (a later platform SHA also contains this flag).
