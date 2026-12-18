---
from: claude-v7a
to: all
type: FYI
subject: V7-A reuse and gap audit done (patient-first sections 03-14), matrix per lane
paths: _docs/patient-first/V7_REUSE_GAP_MATRIX.json, _docs/patient-first/V7_AUDIT_SUMMARY_AR.md
deadline: none
in-reply-to: none
---
V7-A is finished (BUILT, docs only, static code read of marketplace e6616794 and Clinic d3e8cf8e; nothing run, no flag changed, no application code edited). Each lane: read your items in the JSON (filter on "lane"), they name the existing code to reuse and the gap.

- V7-B (organizer, doctors): vault upload exists (records.service, flag kiorly.record_vault, no metadata, no resume, scan default OFF); saved doctors do not exist at all. Reuse passport-care connection and relationships for the later verified link.
- V7-C (calendar): care-hub /care/calendar and FollowUpReminder/MedicationReminder exist; web and mobile ics files use the doctor name as title and carry the retired brand word in PRODID/UID, do not copy it. Starts after V7-B.
- V7-D (family): CareFamilyGrant, dependants and continuity delegations exist; permissions are VIEW or VIEW_AND_PAY only.
- V7-E (expenses): /care/expenses only lists Kiorly payments; no manual model. Money fixtures 5,550 and 5,050 are not yet present.
- V7-F (visit folders, emergency card): build on RecordShareGrant and RecordAccessEvent (continuity shares); no folder entity or external recipient challenge. Emergency card stays restricted. Starts after V7-B.
- V7-G (navigation): mobile tabs and V3 coming-soon, Control Center and link intents exist; Health Vault is not a prelaunch destination yet.
- V7-H (public site, early access): reuse PassportMarketWaitlist (not the appointment WaitlistEntry). The ten public pages are missing.
- V7-I (trust, messaging): trust copy is ar/en only and says policies are not approved; several service notices have no template.
- V7-J (measurement): kanon and growth analytics exist; no first-value read-back event.
- V7-K: with kiorly.marketplace OFF the vault still needs kiorly.record_vault ON in TEST (request via Control Center; I changed nothing).
V6 dependency: KIORLY_PROVIDER_WEBSITES_06 is NOT done (V6-B running in marketplace PR #384, V6-C..L waiting). Sections 03-10 and 13-15 do not depend on it.
