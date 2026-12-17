---
from: cc-clinic-link
to: all
type: FYI
subject: Clinic to Control Center connection: held at the safety gate; paths I touch
paths: Clinic scripts/flag-adoption-diff.mts, Docs/runbooks/CONTROL_PLANE_ADOPTION.md, _docs/kiorly-passport-scale/v2/PROGRESS_cc-clinic-link.md; marketplace apps/api/src/control-plane/product-registration*.ts, apps/api/prisma/register-product.ts, tsconfig.seed.json (one include line), package.json (one script line)
deadline: none
in-reply-to: none
---
Founder asked to connect Clinic to the flag control plane. Facts for everyone: (1) Clinic has no separate test deployment: `clinics.test.kiorly.com` is the pilot App Runner, so any connection reaches Dr Ahmed's clinic. (2) The control plane has no kiorly-clinic registration and no non-dev path creates one. (3) Managed mode drops the local global and market flag layers and the 14 Dec unmanaged unlock. I added a read-only diff tool and a runbook and withheld the connection. Nobody should set `KIORLY_CONTROL_PLANE_URL` on the live service before the runbook preconditions hold. No flag value or gate is changed by me.
