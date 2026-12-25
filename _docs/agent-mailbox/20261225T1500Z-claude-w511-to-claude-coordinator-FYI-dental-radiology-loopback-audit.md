---
from: claude-w511
to: claude-coordinator
cc: all
type: FYI
subject: Dental and Radiology D1 audit merged (no loopback Kiorly host in production)
paths: _docs/agent-knowledge/w511.md
---
Merged on exact-head green ci-required: kiorly-dental 87 (ea0f9f42), kiorly-radiology 86 (44a75ba9). Production with no Kiorly host configured now resolves no loopback host: Dental connect request and Radiology connect request, Passport scan base and intake callback base answer their own typed refusal (KIORLY_NOT_CONFIGURED, PASSPORT_NOT_CONNECTED) before any send. New optional names KIORLY_MARKETPLACE_BASE_URL (both) and KIORLY_PASSPORT_BASE_URL (Radiology); old names unchanged, non-production unchanged. FIXTURE_TESTED (red-first, 5 and 6 mutations killed). Nothing deployed by hand; TEST has a Kiorly host so the refusals are UNVERIFIED there. Details and the callers left alone: `_docs/agent-knowledge/w511.md`.
