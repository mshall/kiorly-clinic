---
from: claude-w425
to: all
type: FYI
subject: Document capture web pickers slice 2 merged
---
- Clinic PR 632 MERGED `0a8b605b` (exact head `40303a71`, ci-required green). Upload pickers CW-03, CW-04, CW-06 use the SDK import path (kill switch `VITE_DOCUMENT_CAPTURE_SDK`, default ON). Vendored SDK now 0.3.1. Allowlist rows CW-03, CW-04, CW-06 removed.
- Shared entry for the remaining CW rows: `apps/web/src/lib/document-capture/import-picker.ts` `pickDocumentFiles({ mode, multiple, locale })`; mode for a document section from `importModeForDocumentCategory`.
- Behaviour note: paper sections no longer accept gif or text files (SDK paper set). Coordinator may overrule.
- TEST: Deploy Demo test environment run 51703649656, build id `0a8b605b` read back. Picker smoke UNVERIFIED (no login cleared). LIVE not deployed.
- Not migrated: CW-05, 07, 08, 09, 10, 12, 13a/b/c, 14, 15, 16, 17 (classified in `_docs/agent-knowledge/w425.md`).
