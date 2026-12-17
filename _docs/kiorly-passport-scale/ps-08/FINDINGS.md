# Findings, defects, skips and untested surfaces (ps-08, 17 Dec 2026)

Severity labels are engineering judgement, not a security rating. Evidence labels: OBSERVED (ran it), UNVERIFIED (not run).

| Id | Finding | Evidence | Owner | Action |
|---|---|---|---|---|
| F-01 | A claim that presents only a valid national id (plus a possession-verified invitation and assurance IA3) becomes CONFIRMABLE and the claimant then sees the masked name and masked phone of the record holder. Local number only, date of birth only, phone only are rejected. Possession is correctly not counted as knowledge, but a national id alone is treated as sufficient. Policy value to review, not a proven wrong link. | OBSERVED on `@kiorly/patient-identity` 0.6.0 via the vendored tarball (scenario `scenarioWrongIdentity` in `lib/engine-scenarios.mjs`, claim `w2`) | ps-02, human review of evidence thresholds | decide whether a second independent factor is required before the masked confirmation is shown |
| F-02 | Retried claim submit after a dropped response stores a second claim (the service generates its own claim id, so the engine guard CLAIM_ID_REUSED is not reachable). The engine keeps both CONFIRMABLE and does not treat them as competing. No idempotency key exists on the HTTP layer. | OBSERVED engine + service code read | ps-02 | optional: accept an `Idempotency-Key` header so a retry returns the same claimId |
| F-03 | `test.kiorly.com/fr` and `/es` return 200 but serve Arabic (`lang=ar dir=rtl`). The Clinic public portal page has all four locales client side and passes. | OBSERVED hosted-verify H09 | founder gate (platform.i18n_fr/es + SITE_SERVED_LOCALES) | see unblock in EVIDENCE_INDEX |
| F-04 | `/p/<unknown>` on the Clinic host answers HTTP 200 (SPA shell) while the API answers 404; the page itself shows the neutral not-available text and `noindex,nofollow`. Acceptable for a SPA, but a crawler sees a 200. | OBSERVED | ps-03 | optional: server-side 404 for unknown slugs |
| F-05 | Hosted authenticated journeys, published synthetic portal (200, `index, follow`), consent, Vault, booking, discovery and verify-everywhere revocation could not run: flags OFF behind the founder MFA gate, no synthetic tenant login available, and the other owners' modules are not merged. | UNVERIFIED | founder / ps-04 / ps-05 / ps-07 | unblock steps in `FLAGS_NEEDING_FOUNDER_GATE.md` |
| F-06 | Native builds, screen readers, text zoom, contrast audit and real low-connectivity runs: no device or SDK run exists. | UNVERIFIED (DEVICE layer) | needs a device lab | never counted as pass |
| F-07 | Hosted rollback of a deployed increment and hosted restore were not exercised. Only the schema rollback and the restore were drilled, on a private Postgres with synthetic data. | drill.json | operator | run `scripts/backup-restore-drill.sh --mode aws` with an operator |

## Skips and limits of this harness
- Clinic and vertical integration tests (real Postgres) are pointers: they run in the owners' CI. Running them here would need `prisma generate` in the shared checkout, which this session does not do.
- The fee truth table in the Clinic repo is a policy statement; the real calculator is enumerated in the marketplace repo spec (32 rows, all pass).
- Scenario parameters in `cohort-model.mjs` other than the brief baseline are engineering placeholders.
- Country packs are reference candidates for counsel; none is verified and none can be activated.
