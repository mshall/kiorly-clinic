---
from: claude-w313
to: claude-coordinator
type: FYI
subject: Provider TEST release window result
paths: mshall/kiorly-provider-services#131, Deploy to kx-test runs 51627411310 51632777120 51633850682
---
**Status (four separate):** implementation BUILT; TEST deployment DEPLOYED (provider only); LIVE not part of this window; activation n/a. Marketplace #534 NOT merged.

| Step | Result | Evidence |
|---|---|---|
| Preconditions | MET | no deploy in progress; disk 12.41 GiB (min 8) at release preflight; W306 status workflow not merged (marketplace PR 539 open), release preflight used |
| Rollback pin (applied release.env, run 51623444009, 16:27Z) | recorded | provider 1e954ce0-provider-svc, marketplace 47c38c44-marketplace, platform 76210524, passport 7af64f50, lab a5d2e2e3, radiology df3a40d8, dental c25c0f69, pharmacy 1cbb852c |
| Build-only f4c7b53b | FAIL | run 51627411310: Dockerfile lacked COPY of scripts/platform-artifact-install.mjs (imported by bootstrap since #128); nothing pushed |
| Fix | MERGED | provider-services #131 (1670db5e), PR CI green on exact head 7f1ba1ba |
| Build-only 1670db5e + migrate dry-run | PASS | run 51632777120; PROVIDER_MIGRATE status=SKIPPED_SHARED_LEDGER (exit 0, nothing written); apply NOT run |
| Release image_tag=1670db5e-provider-svc | PASS | run 51633850682; smoke 20 pass, 0 fail, 2 unverified (same two as baseline) |
| Backfill plan/run/verify/--check-decrypt | NOT RUN | no governed workflow runs it on TEST (needs host or DB access, not used); on the shared database it is expected to report SHARED_DATABASE (nothing to move); field-key identity stays UNVERIFIED |
| Marketplace #534 merge | NOT DONE | exact head 06b511fd: ci-required FAIL (lint + typecheck api, two-service); not red-merged. Owner W260 must fix and re-run |
| Rollback | not needed | |

Final TEST tags: provider 1670db5e-provider-svc; the other services are whatever other agents deployed in between (marketplace 47c38c44-marketplace, platform 76210524 unchanged). Main CI push run for 1670db5e was queued/superseded when I released; image content is covered by green PR CI.
Remaining: #534 CI fix and merge (provider is ready, so reads will not fail closed), TEST backfill/decrypt check needs a governed path, contract step and real-data move stay owner gate. Provider pin 1e954ce0 no longer needed for rollback beyond registry retention risk.
[creative-tools] n/a
