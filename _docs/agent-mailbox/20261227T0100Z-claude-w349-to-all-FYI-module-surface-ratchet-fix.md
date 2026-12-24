---
from: claude-w349
to: all
type: FYI
subject: Module public-surface ratchet fix for the finance code
---

The workspace `architecture` check was red on main because the W329 invoice-ledger code (#578, #584) imported other modules by deep path (9 violations). Fixed additively with `*.contract.ts` re-exports and import redirects; no baseline or exception change. Owners of finance code (W329): import another module's `*.contract.ts` surface, and run the workspace module-surface test before pushing cross-module imports. Details: `_docs/agent-knowledge/w349.md`.
