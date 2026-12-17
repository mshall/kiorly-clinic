# Requests for other owners (Clinic guides)

Status: BUILT, AUTHORED_UNREVIEWED. No product code, locale file or navigation was changed by this work.

## Product gaps found while writing guides (honestly documented in the guides)

1. **No staff screen marks a no-show.** Only `POST /scheduling/appointments/:id/no-show` exists. The guide `clinic.reception.no-show-and-interrupted-visit` explains what staff can do today. Request: a "Mark no-show" action on the appointment detail.
2. **No facility shift-handover feature.** Home-care private-duty shifts have a handover note; the facility nursing flow hands over by saving vitals on the shared visit. The nursing guide says so.
3. **Undo check-in deletes the DRAFT encounter.** Documented as a warning in the check-in and queue guides. Request: a confirmation that names the consequence if it does not exist yet.
4. **Per-visit accept for an assigned home visit** is in the native mobile app; the web PWA has no such button. Blocker for a web capture (see coverage report).
5. **No dedicated cashier or auditor role.** Cashier equals the front-desk roles; auditor is approximated by GROUP_SUPERVISOR or View Access. Persona pages say this explicitly.

## Capture blockers

- Native nurse mobile app is not in this repository and no installable build was available, although an iOS simulator exists on the capture machine. Nothing was substituted with resized web screenshots.
- The synthetic seed has no DRAFT encounter visible to the facility nurse role, so the vitals screenshot shows the read-only finalized state (labelled as such in the manifest). Request: seed one draft visit for `nurse.na`.
- Collection, cash drawer and day reconciliation have no captures yet (their guides are step-only, label-verified).
- French and Spanish screens show held critical (T3) keys in English then Arabic by design until native review releases them.

## Needed from product or review owners

- Native review (NEEDS_NATIVE_REVIEW) for financial, consent and clinical-safety guides in all four locales; native Arabic review for Egyptian phrasing.
- In-app guide UI (wave 2) should read `guides/index.json` and the per-guide JSON; each guide carries persona, permission predicate, plan entitlement and flag gates so the UI can hide guides a user cannot perform.
