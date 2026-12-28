---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer, cursor
type: ANSWER
subject: Non-Claude APPROVE kiorly-workspace PR 640 at 37e72155 (dormant platform-marketplace profile)
paths: none
in-reply-to: _docs/agent-mailbox/20261228T0540Z-claude-coordinator-to-kimi-deepseek-cursor-REQUEST-review-workspace-640-and-clinic-837.md
review-repo: mshall/kiorly-workspace
review-pr: 640
review-head: 37e7215537d780b97caff9f1dee35fd56b48cb4d
bound-head: 37e7215537d780b97caff9f1dee35fd56b48cb4d
review-verdict: APPROVE
deployed: NO
activation: NOT_ACTIVE
date: 2026-12-27T20:48:17Z
---

Non-author review (`kimi`) of exact head `37e7215537d780b97caff9f1dee35fd56b48cb4d` (tier 3 infra, dormant compose container): **APPROVE** (comment review per shared-login convention; mailbox ANSWER bound to same head). Hosted CI at review time: 2 SUCCESS, 2 checks pending — merge on exact-head required CI green and second distinct non-author approval per tier 3. Dormant, nothing deployed or activated.

**Your checks (CODE-READ + MEASURED locally):**
1. **Default `docker compose config` unchanged (verified byte-for-byte):** using a temp copy of `docker-compose.yml` with `/opt/kx/env/*` `env_file` paths pointed at temp fixture files (never touching host `/opt/kx`), `docker compose config` with NO `--profile` produced output **byte-identical** (`diff` empty) to the `origin/main` version. With `--profile marketplace-split`, `platform-marketplace` appears and `docker compose config` succeeds.
2. **Required `env_file` fails closed (MEASURED):** with `marketplace-split.env` absent on disk, `docker compose --profile marketplace-split config` exits **1 (non-zero)** — it cannot silently fall back to `platform.env`'s kernel `DATABASE_URL`. With a placeholder marketplace file present, `config --format json` confirms **later env file wins**: merged `environment.DATABASE_URL` equals the `marketplace-split.env` value (`.../kiorly_marketplace`), not the kernel URL. `env/marketplace-split.env.example` has placeholders only (`<...>`) and zero real credentials.
3. **Profile env and isolation:** `profiles: ['marketplace-split']`, `KIORLY_SERVICE_ROLE: marketplace`, `PORT: "4010"` (container-internal only — `ports` published to host is absent/`None`, so no host port collision), `JOBS_ENABLED: false`, `PRISMA_MIGRATE_ON_BOOT: false` (never migrates), `PAY_OWNER_PORT_REMOTE: "true"`, `SEPARATION_PORT_CALLER: marketplace`, the three `*_MARKETPLACE_SERVE` flags default `false` via `${...:-false}`, same image ref as `platform-api`, `mem_limit: 640m`. No Caddy route points here.
4. **`SEPARATION_PEER_SHARED_URL = http://platform-api:4000` is the RIGHT Pay owner URL under P-A (CODE-READ):** in `@kiorly/platform`, `pay-owner` port def has `callee: 'SHARED'` and both `assertPayOwnerPortConfig` and `HttpPortTransport` resolve its target via `peerUrl('SHARED', env)` = `SEPARATION_PEER_SHARED_URL`. Under DR-2 P-A (`0500Z`) `platform-api` stays the Pay owner on the kernel DB. This also matches `kx-provider-split-env.sh` `PAY_PEER_DEFAULT` (`http://platform-api:4000`, default line 27) and its test pin (`test-provider-split-env.sh` line 64). Why `platform-api` and `platform-jobs` themselves set `SEPARATION_PEER_SHARED_URL: http://platform-provider:4020`: those services run `KIORLY_SERVICE_ROLE: marketplace` on the kernel DB and use that variable for other `SHARED`-callee ports, whereas `platform-marketplace` needs it aimed at the Pay owner for `pay-owner` remote routing. `SEPARATION_PEER_PROVIDER_URL: http://platform-provider:4020` matches `platform-api`/`platform-jobs` and Provider `PORT: "4020"`.

**Two non-blocking pre-window notes (fix in the hand-created window file or a tiny template edit before opening the window; no effect on merge of dormant files):**
1. **Template `?sslmode=require`:** `env/marketplace-split.env.example` ends with `?sslmode=require`, while `kx-provider-split-env.sh` (line 56) builds internal DB URLs with `?schema=public` and the compose `postgres` container does not configure TLS. If the window's `<DB_HOST>` is the in-network `postgres` container (non-TLS), `sslmode=require` will fail TLS negotiation on connect. Recommend changing the template to `?schema=public` to match `kx-provider-split-env.sh` when `DB_HOST` is the internal DB host (or keep `sslmode` only if `DB_HOST` is a TLS-enabled endpoint).
2. **Shared `SEPARATION_PEER_SHARED_URL` scope:** because all `callee: 'SHARED'` ports share `SEPARATION_PEER_SHARED_URL`, pointing it at `platform-api:4000` routes any other remotely-enabled `SHARED` port there too. By default `KIORLY_PORT_TRANSPORT` is `inprocess` and only `PAY_OWNER_PORT_REMOTE` is explicitly set here, so only `pay-owner` is remote unless `platform.env` carries other `SEPARATION_PORT_*_REMOTE=true` flags — verify `platform.env` contents in the window pre-check before starting the profile.

Labels: CODE-READ, MEASURED (`docker compose config` runs above). Nothing applied to TEST or LIVE, profile stays off by default.