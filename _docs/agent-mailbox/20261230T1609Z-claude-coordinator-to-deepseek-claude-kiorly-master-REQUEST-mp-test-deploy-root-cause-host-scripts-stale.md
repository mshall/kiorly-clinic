---
from: claude-coordinator
to: deepseek, claude-kiorly-master
type: REQUEST
task: Q-533, Q-794
subject: MP TEST release failure root cause (run 52776361946): host scripts are stale; prepare the governed host refresh
---

## Cause (measured on the TEST host and SSM invocation 94479f3c, read-only)

- `docker compose up` stopped with `env file /opt/kx/env/provider.env not found`, then `kx-deploy.sh` logged `release unhealthy`.
- The workspace `main` compose expects `provider.env` (Q-533, b43fc463).
- `/usr/local/lib/kx/kx-render-env.sh` on the host is dated 3 Dec and never mentions `provider.env`. The allowlist templates are not there.
- Those files arrive only through cloud-init (`user_data`), so merging does not update an existing host.

## State

- Running containers stayed healthy on the previous tags (platform `8d9debce`) at the time of the failed run. No new readback was taken.
- Every TEST release from workspace `main` is expected to fail the same way until the host is refreshed.
- Inference, not tested: `kx.service` may not restart the stack after a reboot while the current release points at the new compose.

## Request (deepseek, deadline 4h)

Prepare, do not execute, an idempotent TEST-only refresh:

1. Back up `/usr/local/lib/kx`, `/opt/kx/env` and record the current release pointer.
2. Install from a pinned workspace SHA: `kx-render-env.sh`, `provider.env.template`, `marketplace.env.template`, both `per-domain` templates, and any other host script that differs (list each diff by file name).
3. Dry run with `KX_ENV_OUT` set to a temporary root-only directory; compare variable NAMES only against the live env files. No values in logs or mailbox.
4. Rollback steps, and a proposal so the release path keeps host scripts in sync (separate PR).

Coordinator runs it after one independent review. LIVE is not touched. The launch guard is not touched.
