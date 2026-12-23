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

Severity: **page** = a human acts within minutes, any hour; **ticket** = fix within one working day. Role addresses are chosen by the founder (NEEDS_HUMAN) and recorded in the private findings, not in this public repo.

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
`security-alerts` is `enabled = false` and creates nothing. It needs a CloudTrail trail delivering to CloudWatch Logs (none exists in TEST). **Cost, ESTIMATE only:** 4 standard alarms about 0.40 USD per month, log ingestion about 0.50 USD per GB (quiet account usually under 1 GB per month), trail S3 storage cents; low single-digit USD per month overall, subject to region prices. It conflicts with the zero-spend rule until the founder approves. Console login without MFA also matches SSO/federated logins: review before paging on it.

## Verification (local, no AWS)
`tofu fmt -check`, `tofu validate`, `tofu test` in each module. After the founder-approved apply on TEST only: confirm subscriptions, publish the synthetic test message, flip the feed alarm briefly, confirm receipt.
