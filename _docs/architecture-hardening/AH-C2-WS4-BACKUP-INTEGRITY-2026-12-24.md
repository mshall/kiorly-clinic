# AH-C2 WS4 — backup integrity check (read-only, 24 Dec 2026)

Evidence label: MEASURED (read-only: S3 GET + local gzip/list; no DB write, no restore yet).

| Field | Value |
|---|---|
| Object | `dumps/test/platform/2026-12-24.sql.gz` (TEST backup bucket) |
| Size | 3,278,112 bytes |
| sha256 | 13c1d36b37c3618c52ce060ed3f50816788acf471ddd10789ca2645fc2a57d25 |
| gzip -t | OK |
| CREATE TABLE statements | 605 |
| CREATE INDEX statements | 781 |
| Sample tables | AccountSanction, ActivationRedemption, AiUsage (public schema) |

Notes:
- The backup is the platform (shared) database dump at 2026-12-24 01:36Z; it is a plain SQL gz (not custom pg_dump format) -> restore with psql.
- Next (needs a scratch window): create a scratch database (NOT a TEST target name), restore this dump, compare table count 605 and per-table row counts, drop scratch.
- No restore was performed here; this is the "verified restorable backup" precondition check only.
