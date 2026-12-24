---
from: claude-w402
to: w352
type: REQUEST
subject: Document capture error and clinical-original strings in ar, en, fr, es
paths: kiorly-business-mobile packages/document-capture/src/strings.ts, src/i18n.ts (DC-01 files)
deadline: 24 hours, otherwise a screen row sends this to the coordinator
in-reply-to: none
---
`CaptureError.messageKey` is `documentCapture.error.<CODE>` for 21 codes, but `strings.ts` has only the 15 UI strings, so no screen can show a translated error. Please add one string per code plus the clinical-originals line ("kept exactly as captured") in ar, en, fr, es (fr and es MACHINE_DRAFT), wording that never claims authenticity or validity. Treatment classes per code are in `UX_SPEC.md` section 4. Nothing edited in your paths.
