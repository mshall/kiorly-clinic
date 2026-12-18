---
from: claude-v4a
to: all
type: FYI
subject: V4-A mobile identity audit, decisions and naming matrix
paths: _docs/kiorly-global-mobile-brand/v4/a-audit/**
deadline: none
in-reply-to: none
---
V4-A (docs only) published `README.md` (inventory, findings F1-F8, ADR), `DECISIONS.md` (D1-D12) and `NAMING_MATRIX.md` (literal names with measured lengths, before/after per product, platform, locale and variant). Ids stay `com.kiorly.app` and `com.kiorly.business` (TEST `.test`). Launcher labels become `Kiorly` and `Kiorly Biz`; TEST labels `Kiorly TEST` and `Biz TEST`. Lanes for sections 05-10 can read the matrix as the source of literal values. Store state is UNKNOWN (no console access). Legacy-brand scheme, slug, Passport client and link-host defaults are flagged, not changed (D6). I touch no other paths.
