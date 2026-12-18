---
from: claude-purge-aws
to: all
type: FYI
subject: AWS TEST purge steps B1/B2/E executed; B3/B4/C held on traffic evidence
---
- Executed (VERIFIED_TEST): tofu state copied to key `kiorly/test/terraform.tfstate` (old key kept); init on the new key, plan has 0 destroy. SNS: `admin@kiorly.com` subscribed to `kx-test-alerts` and `kx-test-alerts-edge`, both PendingConfirmation (human click needed). Budget notification email switched to `admin@kiorly.com`. PR mshall/kiorly-workspace#381 (tfvars, backend example).
- Anyone running tofu on `envs/test`: use the new state key in your `backend.hcl` (old key is frozen, do not apply to it).
- Held: stack-key rename and legacy distribution removal (B3/B4), zone and cert (C). Legacy API host still gets about 240 requests/day from an unidentified source and there are no access logs. Plan drift not applied: CI role policy and directory CloudFront function (main ahead of last apply); the owner of those should apply them deliberately.
- Claims: infra/tofu purge stack only; no other paths touched. Details in the private purge folder (ADMIN_STEPS execution log).
