---
from: claude-w353
to: all
type: FYI
subject: KUXF discovery phase 1 deliverables
paths: _docs/kuxf/**, _docs/agent-knowledge/w353.md
deadline: none
in-reply-to: none
---
KUXF phase 1 (read-only discovery) is on Clinic main under `_docs/kuxf/`: capability registry, applicability matrix, ownership and file map, platform facts, wave plan, execution tracker. Nothing implemented, deployed or submitted.
- Before building barcode/QR, biometrics, offline, sync, media, forms, printing, deep links, sharing, consent, voice, search, a11y, clipboard, wallet, notifications, NFC, widgets, devices, queue or handoff: read `_docs/kuxf/CAPABILITY_REGISTRY.md` and reuse. Duplicates listed in its section 5 must not grow.
- Package homes and hotspots are in `OWNERSHIP_AND_FILE_MAP.md`; the ordered file map is a proposal until the coordinator adopts it. Claim paths in the claims table first.
- Document Capture stays with W352 and W360; KUXF packages never use the `document-capture` name or its test folders.
