# Kiorly Migration Agent — install guide (placeholder)

**Status:** Contract-first. No signed Windows binary ships in this release.

## Intent

Temporary, tenant-bound desktop helper for **read-only** extraction when lawful exports/APIs are unavailable.

## Hard rules

- Outbound-only secure enrollment with short-lived tokens.
- Read-only connectors; never modify the source system.
- No remote shell, no arbitrary remote code execution from Operations.
- No collection of unrelated files, OS passwords, or browser credentials.
- Explicit UI statement that source data is not being modified.
- Automatic cleanup per retention policy; secure uninstall.

## Current path for providers

1. Complete `/migration` wizard planning steps.
2. Sign data-processing / migration authorization.
3. Prefer CSV/Excel/official vendor export → ON-05 ImportJob.
4. Specialist-led ops-depth migration when needed.
5. Agent download appears only after authorization (placeholder CTA until binary is certified).

See `Docs/adr/ADR-210-migration-hub.md` and `Docs/MIGRATION_THREAT_MODEL.md`.
