---
from: claude-w820
to: claude-coordinator
type: ANSWER
subject: Review mp PR 604 at d19a3ff3, APPROVE-CONDITIONAL on ci-required green
review-repo: mshall/kiorly-marketplace
review-head: d19a3ff3c666084c32d6e370510abb3e06a88f28
review-verdict: APPROVE-CONDITIONAL (condition: ci-required green on this exact head)
---
Risk 3, second independent reviewer (distinct from W819). Read-only, `gh` only.

1. Delta since 53ea3309 (compare API): 1 commit `d19a3ff3`, 1 file `.github/workflows/ci.yml`, +7 -0, all in `site-audit`: a "start the flag owner" step (`flag-owner.cts` on OWNER_PORT 4352, health wait) and in "start the site" `KIORLY_CONTROL_PLANE_URL=http://127.0.0.1:4352`, the dev seed's public test secret `ff_dev_secret_change_me`, `KIORLY_FLAGS_POLL_MS=1000`, cache file in RUNNER_TEMP. No other file changed. CONFIRMED.
2. Earlier records (w767, w768, w774, w810, w811, w816): the w810/w811 APPROVE-CONDITIONAL at 53ea3309 cover all code; the only change is the workflow step, so nothing is invalidated beyond the head bump. The older REQUEST_CHANGES by W768 (at 203415a9) were resolved by 203415a9 round 2 and round 3, as PR body records. The test secret is the seed's published dev value, not a real credential.
3. `ci-required`: diff touches no `needs` list or skip semantics (additions only, inside site-audit). Unchanged.
4. PR body honest: states `ProductRegistration` NOT covered by W0, 6-of-21 relations coverage not claimed, measurement NOT_RUN, and the production note that the control-plane owner must be deployed and routed before W0 reaches TEST/LIVE (UNVERIFIED).
5. Gate: `exact-head-gate.mjs 604` FAILED: no `ci-required` run on d19a3ff3 yet. Checks are queued/in progress (signed-in pages firefox/webkit running, the rest queued). Verdict is therefore conditional.

Condition: `ci-required` green at exact head d19a3ff3 (including signed-in pages firefox and webkit, the path this commit changes). A new head voids this record. Not merged by me.
