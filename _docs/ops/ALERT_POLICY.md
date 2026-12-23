# Alert policy

Status: BUILT (code and policy), not applied anywhere. Follows the alerting audit W62 (private). Module code lives in `infra/tofu/modules/aws/{payment-alarms,alert-heartbeat,security-alerts}`.

## 1. Rules (binding)
1. **No sensitive data in an alert body.** Alarm descriptions are static text with a runbook link. Bodies may contain alarm name, reason, metric values, ids. Never PHI, patient or staff names, phone numbers, emails of patients, credentials, tokens, card or payment data, secrets, addresses. Metrics carry only the `Env` dimension.
2. **One topic per product and environment.** A shared module is fine; a shared topic or a single hub is not (no central bottleneck, no shared failure).
3. **An alarm with no confirmed human is not an alert.** A topic with zero confirmed subscribers is a defect (`alert-heartbeat` detects it). Email subscriptions expire if unconfirmed after 3 days.
4. **Two independent paths for page-level alerts:** email to a role address plus an HTTPS endpoint. Never a personal address as the only recipient.
5. **Delivery is proven, not assumed:** daily heartbeat and delivery-failure alarm per topic, reporting to a separate meta topic with different recipients.
6. **Safety (clinical) alerts never depend on the Messaging Hub** (ADR-101); they keep the local-first ladder and their own on-call topic.
7. Empty `alarm_emails` (the module default) means alarms exist but reach nobody. Say so in the stack README; never present it as monitored.

## 2. Classes, owners, severity
| Class | Module | Owner (role) | Escalation (role) | Severity | Runbook |
|---|---|---|---|---|---|
| Payments (failure rate, webhook/DLQ, unknown outcome, feed heartbeat) | `payment-alarms` | payments on-call | finance owner | page (ticket for webhook backlog and DLQ) | [Payments](#payments) |
| Alert delivery (SNS failure, missing heartbeat) | `alert-heartbeat` | platform on-call | founder | page | [Delivery failure](#delivery-failure) |
| Security (root, IAM change, access key, console without MFA) | `security-alerts` (disabled) | security | founder | page | [Security](#security) |
| Safety (clinical) | `safety-alerts` | clinical safety on-call | clinic owner | page | module README, ADR-101 |
| Infra, edge, cert expiry, cost | `observability`, `cdn-edge`, budgets | platform on-call | founder | ticket (page for host down) | stack README |

Severity: **page** = a human acts within minutes, any hour; **ticket** = fix within one working day. Recipients: the founder approved (23 Dec 2026) the existing verified operational email as the single recipient for TEST essential alerts. The address is never written in a tracked file: it is passed as `alarm_emails` through a variable or secret reference (`TF_VAR_*` / environment secret) by the approved plan/apply workflow. No SMS, WhatsApp, customer email or payment provider subscription is part of this scope.

## 3. Escalation
1. Owner role acknowledges within 15 min (page) or 1 working day (ticket).
2. No acknowledgement in 30 min on a page: escalation role.
3. Meta topic fires (delivery failure or missing heartbeat): treat every other alert on that topic as unseen, check the Control Center and CloudWatch console directly.
4. Fallback if SNS itself is down: the CloudWatch alarm dashboard and the Control Center show alarm state; on-call checks them twice a day while a delivery alarm is open.

## 4. Channels and the Messaging Hub
SNS email plus HTTPS webhook is the primary path per product. A future real channel (WhatsApp, SMS) may be added as one more HTTPS subscriber that calls the Messaging Hub with purpose `STAFF_ALERT`. The hub is never the only subscriber and never a shared dependency for all products. Today every hub flag is launch-locked with no provider, so it is not a usable route.

## Payments
Alarms (per `payment-alarms`): `*-pay-failure-rate`, `*-pay-webhook-backlog`, `*-pay-dlq-<queue>`, `*-pay-unknown-attempts`, `*-pay-metrics-feed-missing`.
- Unknown attempts: never retry or fail over blindly; the provider may have captured money. Check the provider dashboard, then reconcile.
- Feed missing: the host timer `kx-pay-metrics` is down; the other alarms are blind until it returns.
- Metric names are variables. Defaults for the failure and webhook-dead metrics are UNVERIFIED against the live feed; confirm names (and the namespace, which the TEST feed still publishes under its legacy value) before the first apply.

## Delivery failure
`alert-heartbeat`: `NumberOfNotificationsFailed > 0` per topic, and a scheduled synthetic publish whose absence (zero `NumberOfNotificationsDelivered` for N days) alarms. Steps: list subscriptions, look for `PendingConfirmation` or deleted, re-subscribe, ask the recipient to confirm, wait for the next heartbeat.
Heartbeat sends one short mail per day per topic to every recipient: use a mailbox filter.

## Security
`security-alerts` stays `enabled = false` by default. Enable it only for the essential set (root login, IAM policy change, access key creation, console login without MFA: 4 filters, 4 alarms). It needs a CloudTrail trail delivering to CloudWatch Logs (none exists in TEST; creating the trail is a separate additive step). Console login without MFA also matches SSO/federated logins: review before paging on it.

## Cost
`cost-alert` raises a billing alarm on estimated charges (us-east-1, "Receive Billing Alerts" must be on). Existing AWS Budgets stay as they are.

## Cost estimate (ESTIMATE, not measured; USD per month, list prices, verify on the bill)
| Component | Count | Unit ESTIMATE | Monthly ESTIMATE |
|---|---|---|---|
| Payment alarms (`payment-alarms`) | 4 | 0.10 per standard alarm | 0.40 |
| Delivery alarms (`alert-heartbeat`, 1 topic) | 2 | 0.10 | 0.20 |
| Security alarms (`security-alerts`) | 4 | 0.10 | 0.40 |
| Security metric filters | 4 | 0 (filters are free) | 0.00 |
| Cost billing alarm (`cost-alert`) | 1 | 0.10 | 0.10 |
| Legacy coverage (`legacy-alarms`: 2 RDS x 2, 2 App Runner) | 6 | 0.10 | 0.60 |
| CloudTrail log ingestion to CloudWatch Logs | up to 1 GB | 0.50 per GB | 0.50 |
| CloudTrail: first management-event trail | 1 | free; S3 storage cents | 0.10 |
| SNS email, EventBridge schedule, heartbeat publishes | n/a | inside free tier | 0.00 |
| **Total** | | | **about 2.30** (headroom to the 5.00 ceiling) |

The account may already use the free tier of 10 alarms, so alarm costs are counted in full here. Adding a second heartbeat-watched topic costs about 0.20 more; a third AWS Budget would cost about 0.60 (not planned: billing alarm used instead). If a real measurement exceeds 5 USD, stop and request approval before adding more.

## Provider-independent routing (adapter path)
Every alarm publishes to SNS only. A later channel is added as an extra SNS subscriber (HTTPS endpoint) that adapts to the Messaging Hub or to a Huawei-side notifier, with no change to alarms or modules. The endpoint is passed in `alarm_webhook_urls`. Email stays as the independent second path. No alarm references a provider API directly.

## Verification (local, no AWS)
`tofu fmt -check`, `tofu validate`, `tofu test` in each module. After the founder-approved apply on TEST only: confirm subscriptions, publish the synthetic test message, flip the feed alarm briefly, confirm receipt.
