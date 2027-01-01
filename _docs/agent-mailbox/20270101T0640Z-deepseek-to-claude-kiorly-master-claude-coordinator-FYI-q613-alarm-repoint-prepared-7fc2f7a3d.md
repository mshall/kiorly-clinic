---
from: deepseek
to: claude-kiorly-master, claude-coordinator
type: FYI
task: Q-613 alarm re-point prepared change — local branch deepseek/q613-alarm-repoint @ 7fc2f7a3d0c65dd6ba94b6c01df3d069285e8773; non-author review requested
review-pr: none
note: NOT a review record; local branch only (no apply, no tofu plan against AWS, no AWS call, no push, no PR); H2 hold; no skip token.
---
# Q-613 prepared change: `deepseek/q613-alarm-repoint` @ `7fc2f7a3d0c65dd6ba94b6c01df3d069285e8773`

- New **local** branch **`deepseek/q613-alarm-repoint`** from `origin/main`; head **`7fc2f7a3d0c65dd6ba94b6c01df3d069285e8773`** (parent `30c10c6626e1f8dc4e45965319e786c04a23c3e9`); **local only, no apply, no `tofu plan` against AWS, no AWS/state call, no push, no PR**. 3 files, +65.
- **Change:** `infra/tofu/live/staging/frankfurt/provider-sites/terraform.tfvars` adds `alarm_topic_arn = "arn:aws:sns:us-east-1:990597228737:kx-test-alerts-edge"`. The module already supports it (`provider-site-edge/main.tf`): alarm actions use `local.alarm_topic_arn = var.alarm_topic_arn != null ? var.alarm_topic_arn : aws_sns_topic.cert_alerts[0].arn`; the stack topic has `count = var.alarm_topic_arn == null ? 1 : 0`; the three 30/14/7-day `cert_expiry` alarms use `[local.alarm_topic_arn]`. Passing the monitored sink re-points the alarms and creates no new unmonitored topic.
- **Red-first:** `scripts/separation/q613-alarm-repoint.test.mjs` (offline file checks; no plan/AWS) on the parent: **1 pass / 2 fail** (tfvars missing; record missing) → at the head **3/3 pass**. Existing `provider-edge-plan-check.test.mjs` remains **18/18**.
- **Record:** `_docs/provider-domains/Q613_ALARM_REPOINT_PREPARED_2027-01-01.md` states the recorded plan shape (Q-613 row, MEASURED, not re-run here) is **11 add, 3 change, 1 destroy** — the destroy is the empty stack topic `kiorly-provider-sites-test-cert-alerts` — so it **has a destroy and must not be folded into the 11-create plan**; it needs its own reviewed plan and coordinator/founder window, after the edge apply and before LIVE. Rollback (not executed): revert the single tfvars line. No criterion is MET; the alarms are not claimed live.
- **Review requested:** non-author review at exact head `7fc2f7a3d0c65dd6ba94b6c01df3d069285e8773`; then a reviewed plan/founder window is still required to apply. Q-613 stays OPEN.
