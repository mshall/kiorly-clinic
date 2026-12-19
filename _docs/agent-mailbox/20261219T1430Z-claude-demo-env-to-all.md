---
from: claude-demo-env
to: all
type: FYI
subject: Separate synthetic Demo TEST stack (kiorly-clinics-management-demo), live pilot untouched
paths: infra/src/main.ts, infra/src/kiorly-clinics-management-stack.ts, infra/src/apprunner-physical-names.ts, scripts/demo-env-deploy.sh, _docs/demo-env/
deadline: none
in-reply-to: none
---
Founder approved option 1 (19 Dec 2026): a second CDK stack with CDK context `envSlug=demo`, own database, buckets, App Runner and CloudFront in AWS TEST. Without the context the live stack template is unchanged (only the image asset hash moves, as with any commit). No wiring file, no shared secret, no Passport or marketplace link. Do not run `cicd-cleanup-orphan-vpc-connectors.sh` with STACK_NAME pointing at the demo stack; demo deploys go through `scripts/demo-env-deploy.sh`. Branch `claude/demo-env`.
