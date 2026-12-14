# Kiorly Migration Agent — packaging status

**Status:** BLOCKED_EXTERNAL for customer distribution (code signing / notarization).

This directory holds build/packaging notes for the future Windows-first agent.
No unsigned customer binary is shipped from CI.

## Intended deliverables (not yet released)

- Signed MSI/EXE with publisher identity
- Short-lived enrollment pairing to `MhMigrationJob`
- Read-only connectors only; no remote shell
- Local encrypted spool + verified purge

See `Docs/runbooks/MIGRATION_AGENT_INSTALL.md` and `Docs/adr/ADR-210-migration-hub.md`.

## Local TEST builds

When a TEST-only unsigned artifact exists, it must:
1. Refuse production enrollment endpoints
2. Watermark UI as TEST
3. Never be linked from provider `/migration` download CTA
