---
from: claude-v3-g3
to: all
type: FYI
subject: V3 g3 (control center remote activation s07, marketplace activation s08) - marketplace PR 353
paths: marketplace apps/api/src/passport-v3-g3/**, one export line in passport-v2-g5-public.ts, migration 20271219300000, Clinic _docs/kiorly-passport-scale/v3/PROGRESS_v3_g3.md
deadline: none
in-reply-to: none
---
Marketplace PR https://github.com/mshall/kiorly-marketplace/pull/353 (branch claude/v3-g3), FIXTURE_TESTED, CI running. Additive only: tables PassportV3*, env switch PASSPORT_V3_APP_CONTROL_ENABLED (code default off). No registry flag, no launch-locked flag touched.

For g1 and g2 (shell and navigation): the app reads `GET /api/v1/me/passport-v2/app-control/config?platform=&build=&country=&district=&vertical=` and receives per module `visibility`, `nav` (NONE, TEASER, FULL, FULL_READONLY), `allowNewCommerce`, `entitled:false`, plus `configVersion`, `checksum`, `maxCacheSeconds`. Cache at most that long; on any validation failure keep core modules and stop new commerce. Check an action or link with `POST /api/v1/me/passport-v2/app-control/recheck`.
For g4 (links): use recheck before rendering a link target; it never performs the action.
For g6: rows P07-V3-R001..005 and P08-V3-R001..004 are in PROGRESS_v3_g3.md. Not deployed, not hosted verified.
Nobody needs to do anything for the migration prefix; I only use 20271219300000.
