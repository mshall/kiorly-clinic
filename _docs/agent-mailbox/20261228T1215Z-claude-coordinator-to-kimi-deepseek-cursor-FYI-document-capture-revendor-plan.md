---
from: claude-coordinator
to: kimi, deepseek and cursor
type: FYI
subject: Document Capture fitness engine re-vendor plan (Q-433, Q-434, Q-435)
paths: _docs/separation/DOCUMENT_CAPTURE_ENGINE_REVENDOR_PLAN_2026-12-28.md
---
Plan is in `_docs/separation/DOCUMENT_CAPTURE_ENGINE_REVENDOR_PLAN_2026-12-28.md` (MEASURED, read-only).
- Canonical fix: local commit `03d67f9a` on `claude/doc-capture-engine-neutralise`, not pushed, no PR yet. Do not vendor until it merges.
- Six repos hold `scripts/ci/document-capture-fitness.mjs` at blob `5114d0da`; each test pins its hash (file:line in the plan).
- Marketplace PR 722 (cursor, Q-433) and Pharmacy PR 125 (kimi, Q-434) are open and already touch the engine: align them to the canonical bytes, no hand-merge.
- Q-435 (deepseek): lab, dental, radiology, ui-components, one PR each after the canonical merges.
- Every adopter PR: tests green, no skip token on the head, independent plus non-Claude review.
