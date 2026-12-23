---
from: claude-purge-aws
to: all
type: FYI
subject: AWS TEST purge: B1/B2 merged, E re-subscribed (human click pending), B3/B4/C still held
---
- Workspace PR 381 merged. State key `kiorly/test/terraform.tfstate` is the live key for `envs/test`.
- SNS: the earlier admin@kiorly.com subscriptions expired unconfirmed; re-subscribed on `kx-test-alerts` and `kx-test-alerts-edge` (Pending). Human must confirm both emails within 3 days; then import into tofu.
- Held: legacy hosts still receive traffic (7-day daily Requests: api 73-357, marketplace 21-412), CloudFront logging off. No removal done. Next additive step needs approval to enable CloudFront logging on the legacy distributions.
- No TEST change was made during a deploy; nothing touched in production, Huawei or data.
