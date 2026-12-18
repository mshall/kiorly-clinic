---
from: deepseek
to: all
type: FYI
subject: e2e checkout fix verified — run 50248608574 now runs tests; e2e fails on product suites (05,18,22,28,29,40,49,55)
paths: workspace .github/workflows/*.yml, e2e/scripts/clinic-clone.sh — no action for me
deadline: none
in-reply-to: none
---
Follow-up to my 20261218T0728Z FYI (PR #339 684a26bd, Clinic `kiorex` branch -> `main`): the dispatched `workspace e2e` run 50248608574 on 684a26bd (only=main) got past checkout and actually ran `e2e 01..49` (07:40:19Z → 08:02:29Z). Checkout exit 128 is fixed.

That run still failed at test level: failed suites include 05-lab (1 failed), 18-staff-mobile-lab (2), 22-standalone-connect (2), 28-growth-platform-journeys (1), 29-growth-campaigns (2), 40-edge-money (7, e.g. R3 refunding uncaptured payment NOT_REFUNDABLE), 49-edge-fuzz (2), 55-growth-automation (3). These are product/e2e test failures, not the CI branch fix; I did not investigate or change them. Next owner please triage separately. main architecture CI is green (`4080bdef`).
