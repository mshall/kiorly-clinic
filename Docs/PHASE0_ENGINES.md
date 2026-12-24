# Phase 0 engine integration (1 Dec 2026)

Seven launch-critical capability engines were worked in the Clinic. The rule for this change was **additive, tested, default OFF**: no behaviour change for any organisation while the new flags are unset, no change to the live consent, role or ledger code, additive migration only. Nothing was deployed, and none of the engines is "done" in the programme's sense (that needs a kx-test deployment and a signed-in check; see the per-engine "still open").

Plan and scores: `kiorly-v2/_docs/phase0/ENGINE_INTEGRATION_PLAN.md`.

## Flags (all default OFF; the exact value `true` turns one on)

| Env var | Engine | Effect when ON | When OFF |
|---|---|---|---|
| `INBOUND_DLQ_ENABLED` | E46 | Unexpectedly failed inbound lab events are recorded FAILED, then DEAD after 5 attempts, with their envelope; `GET /admin/inbound-events`, `POST /admin/inbound-events/:id/replay` (organisation administrators, audited) | Identical to before; both endpoints answer 404 |
| `AUDIT_INTEGRITY_ENABLED` | E48 | `GET /admin/audit-integrity`, `GET /admin/audit-integrity/stored`, `POST /admin/audit-integrity/verify` (read-only, organisation administrators) and the daily 02:00 UTC digest job (below) | 404. The job script `npm run audit:verify -w api` needs no flag (it only reads) |
| `SLO_STATS_ENABLED` (default ON since 26 Dec 2026; `false` turns it off) | E50 | Request statistics middleware and a one-minute burn-rate check; `GET /platform/observability/slo` and `/metrics` (platform operators) | `false`: no middleware, no timer, 404 |

E03, E31, E19 and E02 add tests only.

## Per engine

| Engine | What exists | Where | Run it |
|---|---|---|---|
| **E03** tenant isolation | Boots the real compiled API on a free port, two demo organisations, calls every documented route (OpenAPI document) as the first organisation's owner: with the other organisation's ids (reads and writes), with its own ids, and anonymously; an integration-client token; checks the other organisation's rows did not change. A positive control proves the detector sees the other organisation's data when that organisation is the caller. | `apps/api/src/e03-tenant-isolation.integration.test.ts` | `node --import tsx --test src/e03-tenant-isolation.integration.test.ts` (needs the demo seed; runs only on a `test_*` database or `CI=true`, because it writes) |
| **E31** ledger invariants | Seven data invariants over the whole database (revenue gross = net + tax, payment = sum of allocations, allocation = revenue row, refunds <= payment, wallet balance = ledger = open lots, doctor statements, commission charges) and six behaviour invariants on a fresh organisation (awkward cents, over-payment, over-refund, idempotent credit replays, reconcile, revenue-share exactness and stability) | `apps/api/src/e31-ledger-invariants.integration.test.ts` | `node --import tsx --test src/e31-ledger-invariants.integration.test.ts` |
| **E46** inbox and dead-letter | `LabInboundEvent` gains `state`, `attempts`, `lastError`, `lastFailedAt`, `envelope`, `replayedAt`, `replayedBy` (additive migration `20270318090000_inbound_event_dead_letter`); capture wired into `LabResultsService.handleInbound`; replay claims the row atomically, runs the normal handler, audits, puts the row back if it fails again | `apps/api/src/clinical/inbound-dead-letter.service.ts`, `inbound-events.controller.ts`, tests `e46-*` | `node --import tsx --test src/clinical/e46-*.test.ts` |
| **E48** audit tamper evidence | Hash chain over `(createdAt, id)` per organisation, day digests, comparison with a baseline stored elsewhere; structural warnings; read-only endpoint and job | `apps/api/src/audit/audit-integrity*.ts`, `scripts/audit-integrity-verify.ts`, tests `e48-*` | `npm run audit:verify -w api -- --out baseline.json` then later `-- --baseline baseline.json` (exit 1 on suspected tampering) |
| **E19** consent parity | The live consent decisions (five record-share scopes including `RADIOLOGY_REFERRALS`, the PRESCRIPTIONS scope that gates the eRx / Rx hand-off, AI / data / marketplace / marketing) replayed through the engine's `ConsentLedger`; four divergences pinned (see below) | `apps/api/src/compliance/e19-consent-parity.integration.test.ts` + vendored contract fixture | `node --import tsx --test src/compliance/e19-consent-parity.integration.test.ts` |
| **E02** authorization parity | 11 role-gated capabilities x 13 roles against the engine's default-deny policy decision; new-role guard; maker-checker on refunds | `apps/api/src/common/e02-authorization-parity.integration.test.ts` + vendored contract fixture | `node --import tsx --test src/common/e02-authorization-parity.integration.test.ts` |
| **E50** observability | Per-route-class availability and latency objectives, multi-window burn-rate alerts from the shared `@kiorly/engines` 0.1.1 package (vendored tarball), Prometheus text | `apps/api/src/observability/slo/` | `node --import tsx --test src/observability/slo/e50-slo.node.test.ts` |

## Findings (what the tests showed)

* **E03:** no cross-tenant leak found in 927 documented operations (about 680 calls with the other organisation's ids, 201 answered 2xx and each of those was triaged by comparing with the other organisation's own view and with a non-existent id: all behave as scoped or empty).
* **E31:** every data invariant holds on the seeded database. **Gap E31-G1:** a `SERVICE` split payment has no idempotency key and no balance to exhaust, so an identical retry posts a second payment (VISIT and OPERATION targets are protected by their balance). Recorded as a `todo` test; fixing it needs an additive request key and is a money-path change, so it was not made.
* **E19 divergences (pinned, not changed):** D1 `hasActiveConsent` ignores the tenant argument (the hand-off token decision `consentTokenFor` does check it); D2 Clinic consents never expire; D3 a re-grant reuses the row (history is only in the audit log); D4 `DATA_PROCESSING` also accepts any legacy `PatientDataProtectionConsent` row. There is no separate "eRx consent": the eRx hand-off requires an active PRESCRIPTIONS grant. This says nothing about the legal validity of eRx, which is not claimed anywhere.
* **E02:** `employee.manage`, `employee.archive`, `invoice.generate` and `operation.admin_edit_completed` look at the primary role only (additional roles are ignored), unlike the engine and the effective-roles gates. The refund approval flow already has the engine's maker-checker rule.
* **E48:** the audit log had no tamper evidence at all (no chain, no sequence, no trigger). The chain here proves nothing unless a baseline of day digests is kept outside the database; without one the report says so (`NO_BASELINE_FINGERPRINT_ONLY`). A write-time chain would be stronger and needs a write-path change.

## Still open (per engine)

* **E03** quotas and offboarding job; kx-test run; marketplace HMAC platform routes are platform-trusted and only covered by the existing `kx*` suites; the OpenAPI document must stay current (the suite sweeps what the document lists, it was regenerated in this change after being found stale).
* **E31** Lab ledger; kx-test run; E31-G1.
* **E46** only the inbound lab flow is wired (it is the Clinic's claim-then-handle dedupe); no replay screen; no background retry (a redelivery of a failed event is still answered as a duplicate, by design, until an administrator replays it); other inbound paths (WhatsApp, payment webhooks) have their own unique-key dedupe and are untouched.
* **E48** scheduled run of the job and a place to keep baselines (founder decision); write-time chain; other products.
* **E19 / E02** the engines are not the decision point (by instruction); adoption for new sharing paths only.
* **E50** alert delivery: transitions are logged as `SloBurn`; routing to Slack / on-call needs an alert-catalogue entry with a runbook. Statistics are per process and cleared on restart; targets are proposals, never validated by load. OpenTelemetry on the real stack is a separate decision.

## Follow-ups (1 Dec 2026, later)

### E31-G1 fixed: idempotent split payment

`POST /billing/split-payments` accepts the same optional `Idempotency-Key` header as `POST /patients`. With a key, a retry returns the FIRST result (plus `idempotentReplay: true`) and posts nothing; two parallel retries post once (unique index); the same key with a different request is `409 IDEMPOTENCY_KEY_REUSED`; keys are per organisation and per user (only a hash is stored). Without the header nothing changed. Additive migration `20270318100000_split_payment_idempotency`: three nullable columns on `BillingPayment` and a unique index; no backfill, every existing row stays NULL. Tests: the last block of `e31-ledger-invariants.integration.test.ts` (they fail without the fix and pass with it). Clients that retry (offline desk, mobile) must now send the header to benefit; nothing sends it yet.

### E48 daily digest store and job

* **Port and adapters** (`src/audit/audit-digest-store.ts`): `S3AuditDigestStore` writes one small JSON object per organisation and day, `audit-digests/<tenantId>/<YYYY-MM-DD>.json`, to the EXISTING private bucket named by `S3_UPLOAD_BUCKET` (region `AWS_REGION`), write-once (`If-None-Match: *`, the first digest is the evidence), server-side encrypted; contents are ids, counts and hashes only. `FileAuditDigestStore` (`AUDIT_DIGEST_DIR`) is the local adapter for tests and development and wins when set. No new bucket, no infrastructure change.
* **IAM permission an operator must add** to the API task role (nothing was changed in infra): `s3:PutObject` and `s3:GetObject` on `arn:aws:s3:::<bucket>/audit-digests/*`, and `s3:ListBucket` on `arn:aws:s3:::<bucket>` with condition `StringLike s3:prefix audit-digests/*`. Without it the job logs `audit digest job skipped: audit digest store: not authorised ...`, writes nothing and never affects requests.
* **Job** (`AuditDigestScheduler`, the same in-process timer pattern as the other schedulers): once per UTC day at 02:00, only while `AUDIT_INTEGRITY_ENABLED=true`. For each organisation with audit rows it (1) compares the database with every stored day digest and logs each mismatch (`AuditIntegrity` logger, `TAMPERING_SUSPECTED tenant=... firstSuspectDay=...`), (2) stores the digest of each CLOSED day not stored yet, but never while verification of that organisation already fails. A restart or a second instance repeating the run is harmless (write-once).
* **Endpoint**: `GET /admin/audit-integrity/stored` (read-only, organisation administrators, own organisation) compares the database with the store right now and returns the last job summary; `storeStatus` is `COMPARED`, `STORE_EMPTY`, `NO_STORE` or `STORE_UNAUTHORIZED`.
* **Tests** (`e48-audit-digest.integration.test.ts`, 11): both adapters (the S3 one against a fake client: key, bucket, write-once, no row content), the unauthorised path for put and list, no store configured, the schedule (02:00 only, once per day, OFF by default), and a tampered row (edit, delete, back-dated insert) detected with the first suspect day named and no new evidence stored on top.
* **Not verified**: the S3 adapter has never talked to real S3 (fake client only); the job cost on a very large audit table (it re-reads every organisation's rows daily); kx-test. Whoever turns the flag on should first add the IAM permission and watch the first run's log line.
