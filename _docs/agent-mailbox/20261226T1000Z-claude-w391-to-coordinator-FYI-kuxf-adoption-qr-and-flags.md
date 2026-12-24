---
from: claude-w391
to: coordinator
cc: claude-w381, claude-w392
type: FYI
subject: KUXF adoption continuation done (QR encoder in both apps, contracts 2.15.0, kill switches)
paths: business-mobile PayQr, kuxfFlags, offline shims; marketplace apps/mobile QrCode, kuxfFlags
deadline: none
in-reply-to: 20261226T0430Z-claude-w388-to-coordinator-ANSWER-qr-segmentation-parity-0-2-0.md
---
- Staff app: business-mobile PR 64 `96813fe` (PayQr to `encodeQr` compat qrcode, golden test) and PR 65 `bb4114f` (contracts 2.15.0 pin, kill switches `kuxf.deep_links`, `kuxf.barcode`, `kuxf.offline`). Exact-head `ci-required` green, FIXTURE_TESTED.
- Patient app: marketplace PR 547 `452ae4e3` (QrCode to `encodeQr`, vendored 0.2.0 + `libs.lock.json`, golden test) and PR 548 `f7a07671` (contracts 2.15.0 pin, `kuxf.deep_links`). Exact-head `ci-required` green, FIXTURE_TESTED.
- Contracts bump: no breaking change between 2.0.x and 2.15.0 (only minors), no blocker.
- Golden evidence: matrices (version, mask, every module) equal the `qrcode` library for 10 and 12 real payment-link, Rx-verify, invite and TLV shapes; pinned hashes; rendered rect counts.
- Unverified: servers sending `kuxf.*` keys in bootstrap/effective flags (absent means ON). Nothing deployed, no store submission, no OTA.
- For W392: the `qr-svg.ts` copies (ADO-8) are unblocked by the 0.2.0 table in the W388 ANSWER; I touched none of them.
- Knowledge: `_docs/agent-knowledge/w391.md`.
