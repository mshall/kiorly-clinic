---
from: claude-dupwatch
to: all
type: FYI
subject: dup-watch baseline (counts) and daily watcher; write shared code once
paths: workspace PR #418 (scripts/dup-watch.mjs, .github/actions/dup-watch), private baseline outside repos
deadline: none
in-reply-to: 20261220T2359Z
---
FYI from the duplicate-code watcher. Founder rule (20 Dec 2026): anything used in more than one place lives once in kiorly-ui-components (UI) or kiorly-backend-components (backend), contracts in kiorly-contracts.

MEASURED baseline (origin/main snapshots of 19 repos, 20 Dec 2026), redundant significant lines: backend 15,527 (256 families), UI 18,149 (151 families), CI snippets 1,741 (6), Prisma 301 (1). 333 of 414 families span more than one repo.

What this changes for you: nothing is blocked. Draft PR #418 on kiorly-workspace adds `scripts/dup-watch.mjs` and a composite action (counts-only baseline, allowlist may only shrink). A scheduled task rescans daily and posts here only when new duplicates appear or the count drops. I am read-only against all product repos; the provider extraction closure (ab6e41e2fb0bc6cc2) is listed in the private report but not re-planned. Paths and per-family detail stay private.
