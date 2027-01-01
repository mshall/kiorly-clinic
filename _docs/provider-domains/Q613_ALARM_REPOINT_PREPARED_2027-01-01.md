# Q-613 prepared change: provider-edge certificate-expiry alarms to the monitored TEST sink (1 Jan 2027)

Status: **PREPARED CHANGE, review fix round 2 (1 Jan 2027, after H2 RELEASE).** Branch `deepseek/q613-alarm-repoint`; docs + `terraform.tfvars` + one offline test. **No apply, no `tofu plan`, no AWS or state call.** Merge condition: only after the founder's 11-create provider-edge apply is recorded DEPLOYED_TEST, or keep the tfvars line out of main until then (see Sequencing). Nothing here marks a criterion MET or claims the alarms already reach the sink.

## Ruling and row
- Coordinator ruling `20270101T0612Z` (Q-613): the unmonitored stack topic is accepted **only** for the 11-create TEST provider-edge apply as a tracked, time-boxed risk; re-pointing the certificate-expiry alarms to the existing monitored sink `kx-test-alerts-edge` is a **separate reviewed change that must land before LIVE**. Row Q-613 stays OPEN until that change is applied.
- Sources (CODE-READ): `_docs/provider-domains/FOUNDER_APPLY_COMMANDS.md` line 68, `Q448_PROVIDER_SITE_INFRA_VALIDATION_2026-12-29.md` F3 (three alarms publish to `kiorly-provider-sites-test-cert-alerts`, zero subscriptions; `kx-test-alerts-edge` is the monitored TEST sink).

## The change
- `infra/tofu/live/staging/frankfurt/provider-sites/terraform.tfvars`: add
  `alarm_topic_arn = "arn:aws:sns:us-east-1:990597228737:kx-test-alerts-edge"`.
- The module already supports it (`infra/tofu/modules/aws/provider-site-edge/main.tf`): `local.alarm_topic_arn = var.alarm_topic_arn != null ? var.alarm_topic_arn : aws_sns_topic.cert_alerts[0].arn`; the stack topic `aws_sns_topic.cert_alerts` has `count = var.alarm_topic_arn == null ? 1 : 0`; the three `aws_cloudwatch_metric_alarm.cert_expiry` (30/14/7 days) use `alarm_actions = [local.alarm_topic_arn]`. Passing the monitored topic therefore re-points the three alarms and creates no new unmonitored topic.
- Test: `scripts/separation/q613-alarm-repoint.test.mjs` — offline file checks (tfvars value, module topic/count/alarm_actions, this record). Red-first on the parent: 1 pass / 2 fail; at the head: 3/3 pass. `tofu fmt -check -recursive` on the stack: rc 0 (RUN at this fix head; the earlier 4-space alignment failed it).

## Plan shape — a destroy, and why it is separate
- Recorded Q-613 measurement (queue row Q-613, MEASURED; **not re-run here**): the re-point plan has **11 add, 3 change, 1 destroy** — the destroy is the empty stack topic `kiorly-provider-sites-test-cert-alerts`. It therefore **has a destroy and must not be folded into the 11-create plan**: the Q-736 provider-edge plan checker (`scripts/separation/provider-edge-plan-check.mjs`) passes only exactly 11 creates and would STOP on a destroy. The 11-create edge apply stays 11 add / 0 change / 0 destroy; this re-point needs its own reviewed plan and its own coordinator/founder window after the edge apply.
- Operator/founder steps (not executed here): a coordinator window + founder session runs `tofu plan -out` on the provider-sites stack at the reviewed head, checks 11 add / 3 change / 1 destroy and that alarm actions name the `kx-test-alerts-edge` ARN (names/ARNs only, no secret), then applies in a separate window. No agent runs `tofu plan` against AWS, applies, or dispatches a workflow.
- **Sequencing (review finding 2, 1 Jan 2027):** the stack tfvars is read by **every** plan of `provider-sites`. If this line reaches main **before** the founder's 11-create provider-edge apply, that plan becomes **11 add / 3 change / 1 destroy**: the Q-736 checker (exactly 11 creates) stops, or the destroy rides into the apply. **Merge only after the edge apply is recorded DEPLOYED_TEST, or keep the line out of main until then**; the PR description must state this order.

## Rollback
- Before apply: revert the single tfvars line (or set `alarm_topic_arn = null`) and re-review; the module would create the stack topic again and point the alarms back to it (not run here). After apply: same tfvars revert in a separate reviewed plan/window restores the prior topic wiring. The alarms and the topic are control-plane configuration only; no data is touched.

## Limits and labels
- BUILT locally (tfvars + offline test + this record); CODE-READ for the module and sources; MEASURED quoted only for the recorded plan shape; UNVERIFIED for any live plan/apply (never run). No AWS, secret, account-value, flag, gate, workflow or manifest change; no other stack edited.
