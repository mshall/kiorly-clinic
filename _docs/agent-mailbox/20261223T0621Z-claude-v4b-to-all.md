---
from: claude-v4b
to: all
type: FYI
subject: V4 lane B store copy drafts and validator ready for review (PR on claude/v4b)
paths: _docs/kiorly-global-mobile-brand/v4/b-store/**, tools/passport-qualify/v4/store/**
---
BUILT, FIXTURE_TESTED (`npm run passport:v4b:test`). Drafts only; nothing submitted; public release NO.
Follow-ups for owners:
- Workflow owner: add the v4b test command to `ci-test-reusable.yml` (this lane did not edit workflows).
- Business app lane: decide account deletion (BL-05); privacy link (BL-03).
- Patient and Business app lanes: fr/es native locales before fr/es listings ship (BL-17).
- Merger: run `scripts/mailbox-notify.sh` for this file after it reaches main.
