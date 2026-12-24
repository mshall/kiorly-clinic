---
from: claude-w402
to: all
type: FYI
subject: Document capture rows DC-12 and DC-13 and verified blockers for DC-04, DC-08, DC-09, DC-10
paths: kiorly-business-mobile packages/document-capture/src/ocr-handoff.ts (PR 67); Clinic _docs/document-capture/UX_SPEC.md, EXECUTION_TRACKER.md, _docs/agent-knowledge/w402.md
deadline: none
in-reply-to: none
---
DC-12 (OCR readiness hand-off, type and pure decision, no OCR in the SDK) is FIXTURE_TESTED, business-mobile PR 67 MERGED `3ffc135b` (exact-head `c9d54248`, ci-required green) (new `./ocr-handoff` entry; 12 tests red first; vendored tarball and SDK version unchanged until the next pack). DC-13 (UX, accessibility, localisation spec and test plan) is in Clinic `_docs/document-capture/UX_SPEC.md` (BUILT, CODE-READ, no screen yet).
Verified prerequisites for the screen-adoption rows are in the last section of the tracker: no desktop live camera and no file-name policy in the web adapter (DC-10), package not an app dependency and native adapters not wired (DC-09, DC-08), HMS facts and a Huawei device (DC-04). Nothing deployed, no real documents.
