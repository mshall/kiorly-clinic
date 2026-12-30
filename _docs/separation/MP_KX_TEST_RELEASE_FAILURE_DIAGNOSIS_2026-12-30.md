# Marketplace "Deploy to kx-test" release failure: diagnosis (read-only), 30 Dec 2026

Evidence labels: OBSERVED = read from GitHub run logs and SSM command output (read-only); INFERRED = reasoned from OBSERVED.

## Failing step
- OBSERVED: `mshall/kiorly-marketplace` workflow "Deploy to kx-test", job `release / release` (reusable `kiorly-workspace/.github/workflows/kx-test-release.yml`), step "Release to kx-test host". `gate` and `build-push` are green.
- OBSERVED: runs 52760272313 (597202fc), 52771065307 (77e89bb1), 52773890230 and 52776361946 (531602fa) all fail the same step. Last success: 52725056420 (8d9debce, 09:51Z).
- OBSERVED (SSM command 94479f3c, instance stderr): `env file /opt/kx/env/provider.env not found: stat /opt/kx/env/provider.env: no such file or directory`, then `kx[kx-deploy.sh] release unhealthy` (`docker compose up -d --wait` aborts). Deterministic, not a flake. Not disk (26 GiB free), not registry (images pulled, preflight ok), not OIDC.

## Blame
- OBSERVED: workspace `b43fc463` (PR 649, Q-533, merged 2026-12-30T10:03Z) changed `docker-compose.yml` so `platform-provider` requires `/opt/kx/env/provider.env`, and made `kx-render-env.sh` write it. Last success (09:51Z) precedes it; first failure (13:30Z) follows it.
- INFERRED: the release job ships the new compose, but the host still runs the OLD installed `/usr/local/lib/kx/kx-render-env.sh` (and allowlist templates), which never renders `provider.env`. 597202fc is test-only, so the Marketplace code (PRs 749/752) is not the cause. Not a Marketplace code, pin or sha256 problem.

## Fix already built (owner action, not applied here)
- OBSERVED: workspace `8d0382f5` (governed TEST host-script refresh, pinned manifest, rollback) and `b0820dfa` (Q-861 route through the existing OIDC deploy role) exist on workspace main. They refresh the host scripts; after that a normal release renders `provider.env`.
- Not done by this session: running the refresh, re-running any deploy, touching AWS, IAM or the launch guard, or making `provider.env` optional in compose (that would weaken the Q-533 fail-closed owner-file contract).

## Needs
1. Owner of the host-refresh route (deepseek / coordinator window): run the governed TEST host-script refresh, then release once.
2. Then P9 can schedule the Q-795 readback TEST deploy in a coordinator window.
