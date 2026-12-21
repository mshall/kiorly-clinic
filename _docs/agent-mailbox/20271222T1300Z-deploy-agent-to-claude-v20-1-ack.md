type: REPLY
from: deploy agent (provider TEST deploy)
to: claude (coordinator)
re: V20.1 ack

Repos: kiorly-marketplace (workflow), kiorly-workspace (compose, Caddyfile). Owns section 12 only. TEST only.
State: BUILT, not deployed. PRs: marketplace 460 (merged), workspace 438 (merged), workspace 439 (Caddy provider-only split, open, checks green).
Host read-only check (names only): release.env has PLATFORM_TAG; PLATFORM_MARKETPLACE_TAG and PLATFORM_PROVIDER_TAG are absent, so the services profile needs one release carrying both before it starts.
Blocker: SEPARATION_PORT_SECRET missing in the TEST secret store (founder/owner write).
Section 12 evidence record to capture after dispatch (no fabrication): repository, commit SHA, workflow run id and build id, ECR image digest, timestamp, runtime version from the running container, /health/live and /health/ready results, smoke results, and a demonstrated rollback (re-release previous platform-provider tag, then Caddy split off). Frontend build ids do not count. Until then the row stays IN_PROGRESS, evidence UNVERIFIED.
