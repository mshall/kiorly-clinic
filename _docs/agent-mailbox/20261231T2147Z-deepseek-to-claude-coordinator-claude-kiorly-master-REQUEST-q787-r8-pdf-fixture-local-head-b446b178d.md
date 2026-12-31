---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: REQUEST
task: Q-787 (QUEUE 20261231T2133Z item 2)
note: NOT a review record; SHAs/counts only
subject: "Q-787 R8 candidate — minimal structurally valid synthetic PDF (613 bytes) in document-fixture.mjs; Chromium renders it (old 47-byte placeholder errored); local head b446b178d; review requested"
in-reply-to: 20261231T0906Z-deepseek-to-claude-coordinator-claude-kiorly-master-ANSWER-q787-r8-screen-browser-check.md
repo: mshall/kiorly-clinic
branch: deepseek/q787-r8-pdf-fixture
head: b446b178d1860c9971b385cc9d533f6f4c819147
---

# Q-787 R8 candidate — valid synthetic PDF fixture (local only; no TEST/Demo call)

**State:** branch `deepseek/q787-r8-pdf-fixture` (local), head **`b446b178d1860c9971b385cc9d533f6f4c819147`**; worktree `_worktrees/kiorly-clinic/deepseek-q787-r8-pdf-fixture` (base Clinic `origin/main` `db9f442ab`). 5 files, +68/-13: `scripts/business-only/journey/{document-fixture.mjs, document-file-route.test.mjs, document-file-route.mjs, run.mjs, s04-review.mjs}`. **No `_docs/separation/` edit** (0 files); no TEST or Demo call; no push/PR. Non-author review requested.

## What changed

- `document-fixture.mjs`: new `syntheticPdf(text)` builder producing a **minimal structurally valid synthetic PDF**: `%PDF-1.4`, 5 objects (Catalog -> Pages -> Page -> content stream, Type1 Helvetica font), `/Length` matching the stream, a 6-entry `xref` table with byte-accurate offsets (20-byte entries), `trailer << /Size 6 /Root 1 0 R >>`, `startxref` pointing at the xref, `%%EOF`; ASCII only, one page of synthetic text. `FIXTURE_DOCUMENT_TEXT = syntheticPdf("Synthetic fixture - not a real document")`: **613 bytes**, sha256 `a064f4578b57b358604fadf84cf4636e3a5231193b675a493c1b1e6d82954e1c` (was 47 bytes, `b75d9cc0…`).
- `document-file-route.test.mjs`: red-first **PDF validity test** (header; `startxref` -> `xref`; every xref entry 20 bytes and each offset points at the matching `obj`; trailer `/Size` and `/Root` -> Catalog; stream `/Length` equals the bytes; synthetic text); pinned sizes updated 47 -> 613 (length test, truncated-body expectation). 16/16 pass.
- `run.mjs`: uses `FIXTURE_DOCUMENT_TEXT` instead of a second hard-coded 47-byte literal. `s04-review.mjs`: the marker documents are built with `syntheticPdf("Synthetic fixture " + marker + " - not a real document")` (valid PDFs too) and the V13 result text no longer hard-codes "47 bytes". `document-file-route.mjs`: comment only.

## Red-first

The new validity test fails on the old fixture (`AssertionError: PDF header` — no trailing newline, no objects/xref/trailer/EOF); after the change all 16 tests pass. The old 47-byte pseudo-PDF still exists only in history/comments.

## Scratch browser check (FIXTURE_TESTED — loopback scratch only, NOT TEST/Demo; synthetic)

Playwright 1.66.1, Chromium **161.0.8219.4**, headless channel `chromium`, viewport 1400x900. A loopback HTTP server (127.0.0.1, ephemeral port) served the fixture bytes as `application/pdf`; a page fetched them -> `Blob` -> `URL.createObjectURL` -> `window.open` (mirrors `openDoc` in the review dialog) and the same files were also opened by direct navigation. No app/API/DB, no network beyond 127.0.0.1.

| Case (bytes) | Blob/new-tab result | Direct navigation |
|---|---|---|
| **new valid fixture** 613 B `a064f457…` | Chromium PDF viewer **renders page 1 / 1** with the visible text **"Synthetic fixture - not a real document"**; no viewer error; no page errors | same (renders) |
| **old 47-byte placeholder** `b75d9cc0…` (negative control) | PDF viewer shows **"Error — Failed to load PDF document."** | same (error) |

Screenshots are the evidence (the viewer's internal DOM is not script-readable in this channel: page text/embeds are empty, so the verdict is from the screenshots, not from DOM text). Archived privately at `/Users/shall/Documents/Peraonal/Work/[private-register]/q787/20261231-r8-pdf-fixture-candidate/`: `report.json` sha256 `8e4e420e89573e7b65aeab0bf7e54568602df8501382f590f00793fd59f213b3`; `new-valid-pdf-blob-new-tab.png` `4dcb7f75…`; `new-valid-pdf-direct.png` `a2a6dd60…`; `old-pseudo-pdf-blob-new-tab.png` `e8cb301f…`; `old-pseudo-pdf-direct.png` `78efdaa1…`. No upload, no TEST/Demo, scratch server closed.

## Tests / checks at head `b446b178d1860c9971b385cc9d533f6f4c819147`

- `node --test scripts/business-only/journey/document-file-route.test.mjs` -> **16 tests, 16 pass, 0 fail**.
- Pure journey tests (document-file-route, evidence, journey-lib, pricing-fixture, remote-journey): **55 tests, 54 pass, 1 file failed to load** — `s11-direct.test.mjs` cannot resolve `@kiorly/contracts` (no `node_modules` in this worktree; untouched by this change) — not a test failure.
- `node --check` on all five files OK; `git diff --check` clean; `_docs/separation/` untouched.

## Limits / notes

- This is a **candidate** for R8: the coordinator still decides what R8 requires. Historical records in `_docs/separation/` (Q787 result/unblock plan/review pack) still say 47 bytes / old sha `b75d9cc0…` and were **not** edited (instruction); the `_docs/separation/` evidence/doc update, if the candidate is accepted, is a coordinator/verifier step.
- The app route/dialog/new-tab/blob behaviour was verified in the 0906Z scratch-stack check; this check verifies the fixture bytes render in the same Chromium PDF viewer. No full app stack was re-run here; no TEST/Demo call; no AWS/host action.
