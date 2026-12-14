# Migration Hub threat model

Status: **DOCS** (14 Dec 2026). STRIDE-style catalogue for Kiorly Switch / Migration Hub. Not a substitute for counsel review.

Parent: [MIGRATION_HUB.md](./MIGRATION_HUB.md) · ADR: [ADR-210](./adr/ADR-210-migration-hub.md) · Residency: [DATA_RESIDENCY_DECISION.md](./DATA_RESIDENCY_DECISION.md)

---

## Scope

Assets: customer legacy extracts, migration staging storage, `ImportJob` / `OpsMigrationJob` / `BgSwitchProject` records, reconciliation reports, future Windows agent, optional AI mapping assist, cutover/rollback controls.

Actors: provider admins, Kiorly ops specialists, field reps (commercial metadata only for CRM), malicious insider, compromised agent host, external attacker.

---

## STRIDE summary

| ID | Category | Threat | Impact | Mitigation |
|----|----------|--------|--------|------------|
| T-S1 | Spoofing | Attacker uploads a file as another tenant’s import | Cross-tenant PHI write | Tenant-scoped authz; job `tenantId` from session; no client-supplied tenant override |
| T-S2 | Spoofing | Fake “signed” Windows agent | Host compromise / PHI exfil | Code signing, hash pin in install runbook, HTTPS download only; refuse unsigned builds |
| T-T1 | Tampering | Mutate staging extract mid-flight | Corrupt clinical/financial SoR | Checksums, immutable staging objects, audit on commit |
| T-T2 | Tampering | AI/auto-map invents dosages or money | Patient harm / ledger break | AI optional + non-authoritative; forbid auto-commit of critical fields; human approval |
| T-R1 | Repudiation | Cutover without accountable sign-off | Disputed go-live | Provider sign-off record + `AuditLog` on state transitions |
| T-R2 | Repudiation | Silent Marketplace enable | Unwanted commercial exposure | Marketplace **never** auto-on; separate explicit connect audit |
| T-I1 | Information disclosure | PHI in CI logs / crash dumps / demos | Regulatory + trust failure | Redaction; isolated migration storage; ban shared-demo PHI copies |
| T-I2 | Information disclosure | Sales CRM reads imported charts | Unnecessary PHI exposure | CRM roles see commercial metadata only ([BUSINESS_GROWTH_ARCHITECTURE.md](./BUSINESS_GROWTH_ARCHITECTURE.md) §5) |
| T-I3 | Information disclosure | Agent phones home full DB | Over-collection | Contract-first allowlisted extract schemas; least privilege |
| T-D1 | Denial of service | Huge import / connector flood | API/DB exhaustion | Batching, rate limits, size caps, dead-letter, resume/retry |
| T-D2 | Denial of service | Malware in uploaded backup | Pipeline halt / host risk | Malware scan before parse; type validation |
| T-E1 | Elevation of privilege | Rep escalates to PHI via import APIs | Insider abuse | `actingRepUserId` audited; RBAC; no CRM PHI grants |
| T-E2 | Elevation of privilege | Agent gains remote shell | Full clinic workstation takeover | **No remote shell** in agent contract; read-only extract only |
| T-E3 | Elevation of privilege | Ops bypasses rollback gates | Irreversible destroy | Soft-delete / merge tools; prohibit source destruction as default; dual-control for destructive ops |

---

## Egypt PDPL note (needs legal validation)

Egypt’s Personal Data Protection Law (PDPL) and PDPC practice may require controller/processor registration, cross-border transfer approval, and documented lawful basis for processing health data during migration.

| Claim in engineering docs | Status |
|---------------------------|--------|
| “PDPL allows this extract pattern” | **Needs legal validation** — do not treat this threat model as counsel sign-off |
| Frankfurt Path A vs Cairo Path B for EG production | Follow [DATA_RESIDENCY_DECISION.md](./DATA_RESIDENCY_DECISION.md); no silent override |
| Retention of migration staging PHI | Must have explicit retention + erasure; counsel to set periods |

Engineering must: encrypt in transit and at rest, tenant-isolate, minimize, audit access, and refuse production EG extracts without DPA / processing terms recorded on the Switch project.

---

## Prohibited operations

1. Reverse engineering competitor auth, encryption, or licensing.
2. Unauthorized live DB access or UI scraping.
3. Remote shell, arbitrary script push, or RMM-style control via the Windows agent.
4. Auto-enabling Marketplace, WhatsApp, or paid entitlements on cutover.
5. AI inventing or silently filling clinical / financial / inventory / identity fields.
6. Claiming certified compatibility for **UNTESTED** Egyptian systems.
7. Copying production PHI into shared sales/demo tenants.
8. Hard-deleting patient documents / S3 objects as a “cleanup” during merge.
9. Logging raw national IDs, full charts, or extract payloads to application logs.
10. Shipping an unsigned agent or documenting `curl | sh` install for PHI hosts.

---

## Residual risks (accepted for Wave 0 docs)

- Desktop proprietary formats remain largely **UNTESTED**.
- OCR/PDF paths will stay human-gated for the foreseeable future.
- Legal PDPL/residency validation is outside engineering ownership.
- Sibling code branches may add Nest surfaces; threat controls must be re-reviewed when agents and connectors ship.
