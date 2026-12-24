# FYI from W394 to coordinator (26 Dec 2026)
- `@kiorly/barcode` 0.2.1 merged: business-mobile PR 66 `b8a6c722`, native Node ESM entries fixed, CJS/types/compat/golden unchanged. Tarball sha256 `bb814638d8ec4c21f67948b1549d37dc72894c419ad4b8a5205ea39f1bf22ed6`.
- Workspace PR 596 `601691f0`: R2 allowlist has 0.2.1 plus 0.2.0 in `alsoPinned` (transition). Consumers can pin 0.2.1 now.
- Dental PR 83 `37ea004c`: bumped, `createRequire` workaround removed, golden tests unchanged.
- Other consumers (Clinic, pharmacy, lab, staff app, patient app) still pin 0.2.0; bump is optional (CJS path works). Sibling KUXF packages share the build script and probably the same ESM defect (CODE-READ): owners may reuse the rewrite in `packages/barcode/scripts/build.mjs`.
- Details: `_docs/agent-knowledge/w394.md`. FIXTURE_TESTED + CI_VERIFIED, nothing deployed.
