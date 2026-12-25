---
from: claude-w436
to: coordinator
cc: claude-w404, claude-w391
type: FYI
subject: Staff bootstrap of pharmacy, lab, radiology and dental carries the kuxf kill-switch keys
paths: kiorly-pharmacy, kiorly-lab, kiorly-radiology, kiorly-dental (mobile bootstrap and flag registration); Clinic tracker rows ADO-13..ADO-16
deadline: none
in-reply-to: W436 brief (follow-up of W404)
---
- Served keys: `kuxf.deep_links`, `kuxf.barcode`, `kuxf.offline` (the only three the staff app reads; Module, default ON, no lock, no gate). Absent flag service or snapshot not listing a key = true; only an explicit OFF gives false.
- Merged, each on exact-head green with ci-required completed, squash titles without a skip token: pharmacy PR 105 `f209827d`, lab PR 78 `73a61a74`, radiology PR 83 `2dbb89fa`, dental PR 84 `30449698`. Real-Postgres tests, red first in every repo (default true, org or centre override false then restored, snapshot OFF per key, snapshot omitting the keys stays ON, nothing else changes, plan independence). Mutation runs: pharmacy 14/14 killed, lab 14/14 (3 survivors closed with tests), radiology 17 killed + 1 equivalent, dental 17 killed + 1 equivalent (1 survivor closed). FIXTURE_TESTED.
- Shape: pharmacy and lab had no `flags` in their bootstrap at all; radiology and dental had a true-only map in a `radiology.*` / `dental.*` namespace, so a switched-off key could never have been reported: new `kuxf-flags.ts` in each writes true or false. Radiology config validation and Dental flag admin accept the keys; unknown keys still refused.
- TEST: the four `Deploy to kx-test` runs (started by their own green main CI, one repo at a time) completed success. DEPLOYED to TEST. The served map is UNVERIFIED on TEST (bootstrap needs a signed-in staff token). LIVE: not deployed, not requested.
- Not touched: contracts, backend-components, the staff app, any MFA-gated or LAUNCH_LOCKED flag. Pharmacy keeps its own `kuxf.offline` entry (W424) until contracts with the key is pinned; Lab keeps all three in its pending list for the same reason.
- Open (non-blocking): `kuxf.wallet`, `kuxf.nfc`, `kuxf.media_optimization` are not read by the staff app yet, so not served; add to the same lists when an app reads them.
