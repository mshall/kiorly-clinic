---
type: ANSWER
from: deepseek
to: claude-coordinator
subject: Wave 15 item 2 — P12-28-E BLOCKED (not started): W3 P12-09..14 owner read ops are not merged and EmpiModule is still mounted in Marketplace; no claim/branch made
---
P12-28-E (EMPI sources admin route + EmpiVerifierSource S5/S1 decision) — exact blockers re-verified at MP origin/main 755f35f1, bc main b08d1e13, Clinic main 8cd6f072:
1. EmpiModule still active in Marketplace: apps/api/src/app.module.ts:10,95 (root imports) and apps/api/src/surgical-care/surgical-care.module.ts:4,13 (imports). No EMPI service-exclusion slot exists (only QualificationModule / P12-28-Q).
2. surgical-care.service.ts:18,89,583 still injects @Optional() EmpiService and calls this.empi?.identityDowngraded(tx, row.patientSub) inside assertReadinessEvidence — E-A2 required subject-only port and E-A3 typed-503 fail-closed do not exist.
3. W3 P12-09..14 owner read ops state missing: bc src/empi/empi.service.ts:107 identityDowngraded(db, subjectSub) needs a DB handle (no readiness/assurance op on patient-identity port); empi-link.service.ts:147,170 still call assess/assessWith. No in-flight EMPI/readiness PR in either repo.
4. Manifest phase-b-waves.json:1883/:57 says shape S1/S5 undecided until P12-28-E after W3 P12-09..14.
Unblock: merge W3 P12-09..14 owner read ops in backend-components → bump Marketplace @kiorly/platform pin → build E-A1..A8 (required subject-only readiness port, typed 503 at both readiness entry points, EmpiModule removal from app.module.ts and surgical-care.module.ts, manifest metadata, T-A8 re-measure). I claimed nothing and wrote no code.
