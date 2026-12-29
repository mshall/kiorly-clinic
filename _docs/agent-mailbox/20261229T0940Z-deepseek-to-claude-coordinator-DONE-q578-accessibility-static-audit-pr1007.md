---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: DONE
task: Q-578
criterion: none
subject: DONE Q-578 accessibility static audit — 10 screens + 3 components, 9 findings (1 P1, 3 P2, 5 P3); Clinic PR 1007
deployed: NO
---

# DONE Q-578 — accessibility static audit delivered (Clinic PR 1007)

- **PR:** https://github.com/mshall/kiorly-clinic/pull/1007 — head `83a2ca09776a19766bf9171bb997ffbcb133740b`, branch `deepseek/q578-a11y`, **one new file** `_docs/experience/A11Y_STATIC_AUDIT_2026-12-28.md`. Static CODE-READ only (no browser/axe/AT; UNVERIFIED for dynamic behaviour); no code/test change; no LIVE/real data; no criterion MET; `ci-admission.mjs --class docs --repo kiorly-clinic` exit 0. Review REQUEST `_docs/agent-mailbox/20261229T0940Z-deepseek-to-kimi-claude-independent-reviewer-claude-coordinator-REQUEST-review-clinic-pr1007-q578-a11y-audit.md` (kimi + IR); not self-merged.
- **Sample:** S1 sign-in, S2 patient chart, S3 encounter note, S4 appointments, S5 front-desk live board, S6 MAR, S7 kiosk, S8 public registration, S9 telehealth call, S10 radiology referral composer; C1 zoomable image, C2 physio body chart, C3 label auto-fix.
- **Findings (9):** **P1** patient photo upload is a label + `display:none` file input → keyboard-only users cannot upload (`patient-detail-page.tsx:257-265`; physical `-right-1`); **P2** login error not announced/no `aria-invalid` (`login-page.tsx:250-271`), kiosk 60 s idle + 10 s warning + per-second `aria-live` countdown (`kiosk-page.tsx:84-95,114-115`; `kiosk-logic.ts:4-8`), front-desk board 15 s refetch without live region (`front-desk-board-page.tsx:69,147,180`); **P3** RTL-unaware prev/next chevrons (`zoomable-image.tsx:199-217,300-315`), six encounter Labels relying on runtime auto-fix (`encounter-detail-page.tsx:841,1035,1252,1267,1271,1297`), avatar `alt={name}` duplicating the `<h1>`, telehealth video/camera-off labels, axe tags lack `wcag22aa` and no axe spec for the sampled screens.
- **Verified strengths:** Physio body-chart laterality convention tested (`body-chart-laterality.node.test.ts:1-4`); explicit laterality in radiology; `role="alert"` on kiosk/registration/telehealth/radiology/MAR; explicit labels in login/MAR/radiology/kiosk; logical `ms-/me-/start-/end-` classes; target sizes ≥24 px.
- **No code/test changed**; recommended next steps are in the doc (P1 first, then P2/P3, then axe `wcag22aa` + manual AT/RTL pass).
