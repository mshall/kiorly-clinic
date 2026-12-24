# Document Capture UX, accessibility and localisation spec (DC-13, W402)

Status: BUILT (specification, CODE-READ against `kiorly-business-mobile` `packages/document-capture` 0.2.0 at `b8a6c72`). No screen is built from this yet; DC-09 (Kiorly for Business), DC-08 (patient app) and DC-10 (web) implement it. Nothing here is device evidence, no screen reader or RTL claim is made until the manual rows in section 9 are run. Standard: `README.md` in this folder. Wording of every string stays in the SDK (`strings.ts`, `session/hint-strings.ts`, `ocr-handoff.ts`); this file never replaces them.

## 1. Scope and ground rules
- One capture flow for paper documents on iOS, Android (GMS), Huawei (HMS, when verified) and web, built on the SDK session (`CaptureSessionController`, `buildReviewViewModel`). A screen is a thin mapping of the view model to views; it adds no capture logic and no image processing.
- Components come from `kiorly-ui-components` (web) and the app's existing UI kit (React Native). No component is copied from a generated or template source; creative-tool output is reference only (section 10).
- Clinical photographs (CLINICAL_ORIGINAL), DICOM, Aesthetics and calibrated 3D inputs never use this flow's document steps: no scanner step, no crop, rotate-and-enhance, filters or "auto" labels; they get the plain camera or import path and the "kept exactly as captured" notice (section 5).
- No state is conveyed by colour alone; no document content, file name, OCR text or location appears in logs, analytics, announcements read to remote services or screenshots of the app switcher (section 7).

## 2. Flow (document modes)
1. Entry: a primary "Scan document" action (`documentCapture.scan`) when the adapter reports the scanner `AVAILABLE`; a secondary "Choose a file" (`documentCapture.import`). Where the scanner is `UNAVAILABLE`, `UNVERIFIED` or `REQUIRES_COMPONENT_DOWNLOAD` the primary action becomes camera or import and a short reason line is shown (`documentCapture.unavailable`); the SDK plan decides, the screen never probes the platform itself.
2. Capture: the native scanner owns its own UI on iOS and Android (not styled by us; our screen wraps it with a header, a Cancel path and the permission explanation). Web and Huawei use the SDK camera or file input; the Huawei in-house capture screen follows section 6 once DC-04 has verified facts.
3. Review (the only screen we design in detail): page strip, large preview, per-page quality line, actions Retake, Remove page, Add page, Done, Cancel. Reorder is offered only when two or more pages exist.
4. Upload: progress, retry and resume exactly as the `upload` entry defines; the user can leave and come back only where the app's offline class allows (KUXF classes: no offline queue for clinical orders, prescriptions or payments).
5. End: success confirmation that states what was sent in plain words (number of pages), then temp files are already deleted by the controller.

## 3. Review screen requirements
| Area | Requirement | SDK source |
|---|---|---|
| Page strip | One item per page; each item has an accessible name `Page N of M. <quality label>`; the selected page is announced as selected; items are real buttons, not images with gestures only | `ReviewPageVM.accessibleLabel` |
| Quality | Text label plus a glyph (check, warning, error, unknown) plus, where the hints exist, the hint text; colour is only a third channel. UNSUPPORTED reads "Quality could not be checked", never a green tick | `qualityGlyph`, `qualityLabel`, `hints` |
| Blocking | An UNACCEPTABLE page blocks Done unless the owner enabled the person override; the blocked state is explained in text beside the disabled button (a disabled control alone is not an explanation) | `blocksSubmit`, `canConfirm` |
| Page count | A live-region announcement when pages are added or removed (`Pages: N`) | `pageCountAnnouncement` |
| Touch targets | Design target 44 pt (the SDK constant); never below 24 CSS px on web (WCAG 2.5.8) with 8 px spacing between adjacent targets | `minTouchTargetPt` |
| Reorder | Drag is never the only way: Move earlier and Move later actions exist on each page (WCAG 2.5.7 dragging movements) | session `reorder` |
| Edits | Rotate and crop-adjust are shown only when the platform module provides an `EditApplier` and only for document modes; otherwise the controls are absent, not disabled | `buildReviewViewModel(..., editsAvailable)` |
| Destructive | Remove page and Cancel with pages present ask for confirmation in plain words and name the consequence ("pages will be deleted from this phone"); focus returns to the page strip after a removal | session `delete`, `cancel` |
| Status messages | Quality results, upload progress and errors use status roles (polite live region; assertive only for a blocking error) without moving focus (WCAG 4.1.3) | n/a |

## 4. Error and unavailable states (all 21 codes, one treatment each)
Every error carries the key `documentCapture.error.<CODE>` (`CaptureError.messageKey`). The 15 current SDK strings do NOT include these keys: the error wording is a gap owned by DC-01 (`strings.ts`, REQUEST sent with this PR); until it lands a screen must not invent per-screen wording. Treatment classes:
| Class | Codes | Treatment |
|---|---|---|
| Permission | `PERMISSION_DENIED` (retryable), `PERMISSION_BLOCKED` | Explain why the camera is needed (`documentCapture.permission.camera`), offer Try again; for blocked, offer Open settings and Choose a file instead |
| Scanner path | `SCANNER_UNAVAILABLE`, `SCANNER_COMPONENT_DOWNLOAD_REQUIRED` (retryable), `DEVICE_UNSUPPORTED` | Fall back automatically as the SDK plan says; tell the person which path is used in one line; a first-use download shows progress and a text alternative, and never blocks import |
| Policy (developer error) | `TRANSFORMATION_FORBIDDEN`, `SCANNER_NOT_ALLOWED_FOR_MODE`, `RAW_CAMERA_NOT_ALLOWED_FOR_MODE`, `IMPORT_NOT_ALLOWED_FOR_MODE`, `CAPTURE_DELEGATED_TO_OWNER`, `ADAPTER_NOT_FOUND`, `ADAPTER_VENDOR_NOT_ALLOWED_IN_BUILD` | Must never reach a person in a correct build (tests and the fitness rule catch them). If one does: neutral "This action is not available here" plus a support reference, no raw code in the visible text |
| Input | `PAGE_LIMIT_EXCEEDED`, `FILE_TOO_LARGE`, `MIME_NOT_ALLOWED`, `QUALITY_UNACCEPTABLE` (retryable) | Say what to change (fewer pages, smaller file, a supported type, retake); name the limits from the SDK, never invented numbers |
| Device | `STORAGE_FULL` (retryable), `TEMP_FILE_MISSING` (retryable), `PDF_ASSEMBLY_FAILED` (retryable) | Offer Try again; for storage, say that nothing was sent and temp pages were removed |
| User | `CANCELLED_BY_USER` | No error UI. Return to the previous screen; no toast |
| Unknown | `INTERNAL` | Neutral failure line, Try again, support reference; never a stack trace or file path |

## 5. Clinical originals notice
For CLINICAL_ORIGINAL, AESTHETICS_ORIGINAL, CALIBRATED_3D_CAPTURE, DICOM_ORIGINAL and GENERIC_FILE_IMPORT the review screen shows one line "The file is kept exactly as captured" (key to be added by DC-01), no quality block (a score may warn but never blocks), no rotate or crop, and the upload part is byte-identical (SDK `integrity-guard`). The screen offers Retake and Remove only. Left and right in clinical photographs and imaging are never mirrored in RTL.

## 6. Huawei in-house capture screen (when DC-04 unblocks it)
It must meet the same section 3 rules and add: a live frame guide with a text instruction (not colour only), a steady-hold hint using the quality hint codes, a manual shutter always present (auto-capture is optional and never the only way), and flash and focus controls with labels. Facts about HMS stay UNVERIFIED until DC-04 verifies them (`PLATFORM_FACTS.md`).

## 7. Privacy in the UI
- The app-switcher snapshot and screen recording of the review screen hide the page images on platforms that allow it (secure flag on Android, blur on iOS); this is a requirement for ID, financial, insurance and consent modes and recommended for the rest. UNVERIFIED until tested on devices.
- Screen-reader announcements use the page position and quality label only; they never read a file name (the SDK generates names), OCR text or metadata.
- The OCR hand-off (DC-12) hint "automatic reading only copies the text" appears wherever the person is told their document may be read automatically, together with the human-review line.
- Clipboard, share sheets and notifications never carry the document or its preview.

## 8. Localisation and RTL (ar, en, fr, es)
- Four locales ship together; fr and es are MACHINE_DRAFT until a human review (the review gates clinical, legal and consent wording only, not the capture chrome). No hard-coded strings, no silent fallback to English for consent, financial, legal or onboarding documents: a missing key fails the test (the SDK already tests key completeness per locale).
- Arabic: layout direction `rtl` from `buildReviewViewModel(...).direction`; the chrome mirrors (page strip order, back and forward chevrons, progress direction); the document image and its crop handles are NEVER mirrored; numerals follow the app's numeral policy (Arabic-Indic or Western) consistently within one screen; page counts use the SDK pattern "عدد الصفحات: N" (one idea per line, a number is never the last token of an Arabic sentence in running text).
- Long French and Spanish labels: buttons wrap to two lines, never truncate; test at 200 percent text size.
- Mixed content (an Arabic screen showing a Latin file type or a number) uses isolation marks or separate elements so bidi order cannot scramble.

## 9. Accessibility and RTL test plan (WCAG 2.2 AA)
Automated (written by the implementing row, run in CI):
| ID | Check | Tooling |
|---|---|---|
| A-01 | Every control has an accessible name from a string key in all four locales | jest on the view model, axe on web |
| A-02 | Quality state never colour only: glyph and label present for each of the four states | view model test (exists in the SDK) |
| A-03 | Touch target at least 44 pt (native) and 24 CSS px with spacing (web), including in RTL | component test, axe `target-size` |
| A-04 | Reorder has a non-drag alternative; focus order follows reading order and mirrors in RTL | component test |
| A-05 | Status messages are live regions and do not move focus | testing-library roles |
| A-06 | `prefers-reduced-motion` and the OS reduce-motion setting remove all transitions in the flow | component test |
| A-07 | Reflow at 320 CSS px and 400 percent zoom without horizontal scrolling of the review screen | Playwright, web rows |
| A-08 | Policy: for each non-document mode no rotate, crop, enhance or scanner control exists | component test per mode |
| A-09 | No file name, path or OCR text appears in any announcement or log line (spy on console and the metrics port) | jest |
Manual (a person, per release, recorded in `DEVICE_TEST_MATRIX.md` once DC-14 creates it; UNVERIFIED until then): VoiceOver on iOS, TalkBack on Android, a hardware keyboard and switch access on web, Arabic RTL walk-through on a real device including the native scanner hand-over and return, 200 percent text size in all four languages, high contrast and dark mode, one-handed reach on a phone with a large screen.

## 10. Creative tools
Consulted before this spec: internal registry first (`kiorly-ui-components` list, button, dialog; SDK `buildReviewViewModel`). One read-only 21st.dev search ('document scan review page thumbnails reorder delete retake') returned photo comparison sliders, decks and an approval queue; none is an editable page strip, and the motion-heavy ones conflict with section 3 (reduced motion, no decorative motion beside a capture). UI8, HorizonX, Spline, UberDesigner and Forge were not queried: this is a specification with no new visuals, and 3D, shader or site-template output has no place in a capture or review screen. The lookup is recorded in the private cache. Creative tools are never clinical evidence.

## 11. Hand-offs
- DC-01: add the 21 error strings and the "kept exactly as captured" string in ar, en, fr, es (fr, es MACHINE_DRAFT) to `strings.ts` (REQUEST in the mailbox).
- DC-05 owners and DC-09, DC-08, DC-10: implement sections 2 to 8 and tests A-01 to A-09 in the same PRs as their screens.
- DC-14: create the device matrix with the manual rows above.
