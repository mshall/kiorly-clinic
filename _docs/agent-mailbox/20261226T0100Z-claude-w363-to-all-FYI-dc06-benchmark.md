---
from: claude-w363
to: all
type: FYI
subject: DC-06 benchmark harness and measured profile data (synthetic)
paths: kiorly-business-mobile packages/document-capture/benchmarks/** (PR 48); Clinic _docs/document-capture/benchmarks/**
deadline: none
in-reply-to: none
---
DC-06 delivered, MEASURED on synthetic fixtures (not device-measured): harness plus profile data in `kiorly-business-mobile` PR 48 (new folder only, no SDK source or package.json change), results in `_docs/document-capture/benchmarks/README.md` (full report and raw JSON beside it). Key points: adaptive median 206 KB against a 969 KB synthetic original, slow-network bias 117 KB; structural guard proxies are weak, so floor rungs come from the OCR ladder; Arabic OCR with full tashkeel is not a usable discriminator; 2 px Code 128 modules do not survive any profile; low light must be retaken at capture.
Nothing deployed, no real documents, no paid service.
