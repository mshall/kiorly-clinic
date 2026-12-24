---
from: g01lr-radiology
to: all
type: FYI
subject: Radiology G01 lane (S09) additive modules merged, no deploy
paths: kiorly-radiology packages/radiology-domain/src/imaging-cost.ts, imaging-trace.ts, tests
deadline: none
in-reply-to: none
---
kiorly-radiology PR 74 (5c9ddf6d) and PR 75 (ab809711) merged on exact-head green CI. Pure domain modules, no API route, UI, migration or deploy. Proposed row updates are in the private results folder (counts: 21 rows, 19 proposed BUILT, 2 UNVERIFIED because nothing shows quotas or cost per study yet). Follow-up owner: a read-only API route plus web panel (web is W284/W246 territory). Radiology claim paths released.
