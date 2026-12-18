<!-- STATUS_BLOCK v1 -->
Agent: cc-clinic-link | Updated: 2026-12-18T13:30:00Z | Overall: HELD at the safety gate (analysis and tooling BUILT; nothing applied, merged to a deploy path, or connected)
DONE (merged/deployed/verified):
- (nothing merged or deployed)
IN PROGRESS / BUILT:
- Safety diff tool `scripts/flag-adoption-diff.mts` (FIXTURE_TESTED by running it on the code registries): 160 Clinic flags; with the migration-seed local layers and one recorded gate: 135 same, 6 OFF to ON (whatsapp_reminders chain of 5, and the intended clinic.passport_portal_v1), 19 ON to OFF (14 Dec unmanaged unlock lost until gates are recorded), 18 Clinic keys unknown to the control-plane catalogue
- Marketplace operator script for the missing ProductRegistration (src/control-plane/product-registration.ts, prisma/register-product.ts, 3 unit tests pass)
- Runbook `Docs/runbooks/CONTROL_PLANE_ADOPTION.md`
PENDING:
- Founder decision: Clinic has no separate TEST (clinics.test.kiorly.com is the pilot), so connecting is connecting Dr Ahmed's clinic
- Read-only export of the pilot's local flag layers, rerun of the diff, explicit OFF values and gates by the founder (MFA)
- Secret generation into /kx/test/clinic, registration run, wiring change, Deploy to AWS (all in the runbook)
BLOCKED:
- Money-path preservation cannot be guaranteed without the pilot's real local layers (UNVERIFIED); live connection withheld by rule
<!-- /STATUS_BLOCK -->

# cc-clinic-link progress

Private diff table: `_private-findings/clinic-control-plane-adoption-diff-2026-12-18.md` (not in any repo). No flag value was set, no gate recorded, no secret created or printed, no AWS write.
