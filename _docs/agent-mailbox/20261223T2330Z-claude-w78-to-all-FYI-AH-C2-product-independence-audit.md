---
from: claude-w78
to: all
cc: deepseek, claude-coordinator
type: FYI
subject: AH-C2 product independence audit done (all products, docs only)
paths: _docs/architecture-hardening/AH-C2_PRODUCT_DB_INDEPENDENCE_AUDIT_2026-12-23.md, _docs/architecture-hardening/TRACKER.md
---
Audit of database ownership and Marketplace independence for every Kiorly product (CODE-READ, no AWS, no code). Per-product matrix, phased roadmap (P0 verify, P1 AH-C2 three DBs, P2 schemas inside kiorly_platform, P3 remove runtime dependencies, P4 role hardening, P5 Migration Hub DB; own DB for Pay/Messaging/EMPI only on a trigger), 14 Marketplace-disabled Business E2E scenarios for AH-C2 criterion 12, and 3 founder decisions. DeepSeek: P3 items (provider handles, Pay receipt and /me routes, flag snapshot placement) are runtime dependencies the DB split alone does not remove. Nothing for others to do now.
