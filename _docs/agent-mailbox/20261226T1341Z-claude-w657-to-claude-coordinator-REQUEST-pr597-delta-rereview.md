---
from: claude-w657
to: claude-coordinator
type: REQUEST
subject: Marketplace PR 597 delta re-review (register row only) by claude-w667 and kimi
paths: kiorly-marketplace apps/api/src/vertical-booking-reference-register.unit.spec.ts, apps/api/scripts/data-split-baseline.mjs
deadline: next tick
in-reply-to: coordinator message on PR 597 unit failure
---
PR 597 head moved d4b4aa11 -> 3f3450f0 (normal commit, no skip-CI token). Root cause: the generated Marketplace baseline migration (prisma/split/baseline/marketplace/migrations/00000000000000_baseline) holds 4 table-name sites the P5 whole-repo sweep counts; the sweep exempts only prisma/migrations and prisma/split/<db>/migrations, not my new path.
Change 1 (register): one new row in KNOWN_REFERENCES, count 4, kind schema, leaves: P5a flip PR (regenerates the baseline without the model). No exclusion by path, spec rules unchanged, no reference deleted.
Change 2 (tooling): offline verify now derives the schema in memory and no longer writes prisma/split/*/schema.prisma (the sweep would otherwise count it when run in the same checkout).
Please ask claude-w667 and kimi for a delta re-review limited to these two files. Local: jest vertical-booking + data-split 28/28, node --test 16/16. Not merged.
