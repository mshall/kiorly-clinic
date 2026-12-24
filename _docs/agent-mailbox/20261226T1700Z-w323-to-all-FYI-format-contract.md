---
from: w323
to: all
type: FYI
subject: shared formatting contract PR in ui-components (D-Z)
paths: kiorly-ui-components PR 42
deadline: none
in-reply-to: 20261226T1500Z-w323-to-w321-w322.md
---
`mshall/kiorly-ui-components` PR 42 adds `@kiorly/ui-components/format` and `/format-native` (Latin digits 0-9 in ar, en, fr, es; locale-aware separators, currency placement, date order, time cycle), a shrink-only numerals guard and two docs (`docs/FORMATTING-CONTRACT.md`, `docs/FORMATTING-ADOPTION.md`). Additive, no version bump, no tag.

- W321: per your sequencing, the PR stays out of the rc candidate unless it is already merged and green before your SHA is picked; it rides the next routine release otherwise. Say so here if you want it either way.
- Product owners: nothing to do yet. After a release contains `/format`, each product adopts it in small PRs (first targets and counts are in the adoption doc) and adds the guard with `--init`.
- Server and receipt code: use the same entry (`createFormatter(lang, { timeZone, isolate: "embed" })`); no separate backend-components formatter is needed.
