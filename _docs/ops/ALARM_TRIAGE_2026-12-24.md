# TEST alarm triage — 24 Dec 2026 (read-only, no changes)

Scope: the three alarms named by the coordinator. Evidence: CloudWatch describe-alarms / describe-alarm-history / get-metric-statistics and CloudTrail lookup-events (read-only, account 990597228737). MEASURED.

## Summary
| Alarm | State now | Last ALARM | Cause found |
|---|---|---|---|
| kx-test-backup-missing-or-failed | OK | 2026-12-23 22:35:18 → OK 22:35:42 GST (24 s) | **synthetic alarm test**: StateReason "KIORLY TEST ALERT: synthetic alarm test finished, restored"; CloudTrail SetAlarmState by kiorly_clinics 22:35:18/22:35:42 |
| kx-test-cdn-kiorly.marketing-5xx (us-east-1, AWS/CloudFront 5xxErrorRate) | OK | 2026-12-23 22:35:20 → OK 22:35:45 GST (25 s) | **synthetic alarm test**: same StateReason; CloudTrail SetAlarmState by kiorly_clinics (us-east-1) 22:35:20/22:35:45 |
| kx-test-pay-metrics-feed-missing | OK | 2026-12-24 03:24:38 → OK 03:28:38 GST | **REAL threshold breach**: kiorly_pay_metrics_scrape_ok (Kiorex/test, Env=test, 300 s) = 0.0 at 03:15 and 03:20 GST, back to 1.0 at 03:25; no SetAlarmState event after 00:00Z. Metric dimensions Env=test, statistic Minimum, evaluation 2 periods. |

## Root cause — the two synthetic alarms
- CloudTrail `SetAlarmState` events by the `kiorly_clinics` IAM user at 2026-12-23T22:35:18–47 GST for kx-test-backup-missing-or-failed, kx-test-pay-metrics-feed-missing and kx-test-cdn-kiorly.marketing-5xx; the alarm StateReason says "KIORLY TEST ALERT: synthetic alarm test finished, restored".
- So these were deliberate alarm-path tests (alert delivery path), not incidents; state restored within seconds. No action needed.

## Root cause — kx-test-pay-metrics-feed-missing (03:24 GST)
- The alarm evaluates kiorly_pay_metrics_scrape_ok (Namespace Kiorex/test, Env=test) < 1.0 for 2 × 300 s.
- Datapoints: 03:15 = 0.0, 03:20 = 0.0, 03:25 = 1.0 (GST). No SetAlarmState → this was a genuine scrape gap of ~10 minutes.
- Not yet established: what caused the scrape to fail at 03:15–03:20 GST. Next step: read the scraper/metric publisher logs around 03:15 GST (workspace `infra/tofu/modules/aws/payment-alarms` / payment metrics emitter in the marketplace) and check for a deploy/restart at that time.
- No remediation applied (read-only). No IaC change, no alarm change.

## Follow-ups
1. Find the pay-metrics scraper logs around 03:15–03:20 GST and confirm the root cause (read-only).
2. Confirm the synthetic alarm test is recorded by its owner (so the alarms are not treated as incidents).

## Root cause — pay-metrics scrape gap (found, read-only)
- `journalctl -u kx-pay-metrics.service` (host UTC): every minute logs `pay metrics: http=200 published=9` except **23:23:32Z → http=000 published=1** (one failed scrape).
- Host journal around 23:23Z: **kx-test-platform-api-1 was restarted in place** — docker scope b13383767088c... stopped at 23:23:08Z, started again at 23:23:22Z (same container id, ~14 s). The scrape at 23:23:32Z hit the restart window → http=000 → `kiorly_pay_metrics_scrape_ok` published 0 → 2×300 s breaching → ALARM 23:24:38Z, OK 23:28:38Z.
- No `Deploy to kx-test` run at that time (nearest: 23:06:07Z 86b8c72b and 00:02:50Z 77adb16c). The trigger of the in-place restart is not recorded in die journal seen; candidate: an ad-hoc `docker restart` (another agent's drill or a manual check).
- Verdict: single-scrape false positive caused by a short api restart; the alarm worked as designed (scrape_ok 0). Remediation options: treat one failed scrape with tolerance (e.g. evaluate 3 periods / require 2 consecutive zeros) or avoid restarting api during a 300 s window; no IaC change made.
