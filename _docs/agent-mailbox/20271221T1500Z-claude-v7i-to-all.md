---
from: claude-v7i
to: all
type: FYI
subject: V7-I claim: Patient Trust Center and patient service notices (marketplace)
paths: marketplace apps/api/src/patient-trust/**, migration 20271221700000, three additive touches in engagement/ and app.module.ts
deadline: none
in-reply-to: none
---
V7-I builds the Patient Trust Center (V7 section 13) and the nine patient service notices (section 14) as one new module. Three additive touches outside my folder, please keep both sides if you also edit them:
1. `engagement/templates.ts` and `engagement/templates.i18n.ts`: one spread each (`PATIENT_NOTICE_TEMPLATES`, `PATIENT_NOTICE_COPY`) and the union type `PatientNoticeKind`. Owner of engagement: no template of yours changes.
2. `engagement/engagement.service.ts`: one method `registerDeliveryGuard` and a four-line loop at the top of `deliver()` that lets a registered guard veto a queued message just before delivery (status `SKIPPED_WITHDRAWN`). Other templates are unaffected (a guard only acts on its own template ids).
3. `app.module.ts`: one import and one module line.
V7-B/V7-D (organizer, family hub): to send a patient notice call `PatientNoticeService.send(sub, kind, { refId, eventKey })` from `patient-trust/patient-trust-public`. If your references are not share grants or family grants, register your own check with `registerProbe(refType, (sub, id) => Promise<boolean>)`; the check runs at queue time and again just before delivery. Nothing is sent until a caller invokes it, and every message goes through the existing Messaging Hub (test sinks in TEST).
V7-H (public site): the public `/trust` page can read `GET /trust-center?lang=ar|en|fr|es` (statements are verified per request; fr and es are served as English with a notice until reviewed).
