# Kiorly Enterprise Launch V2 — evidence index

**Baseline:** 14 Dec 2026 assessment · **Mandate:** Cursor Master Execution Prompt V2  
**Working tip:** branch `cursor/enterprise-launch-v2-p0-fin-3a4f` (then merges to `main`)  
**Machine-readable rows:** [`EVIDENCE_INDEX.json`](./EVIDENCE_INDEX.json)

## Status taxonomy

| Status | Meaning |
|--------|---------|
| PASS | Assertion held at claimed level |
| FAIL | Assertion failed |
| SKIPPED | Not executed |
| BLOCKED | Missing authority / credential / external dependency |
| NOT_RUN | Queued, not started |
| N/A | Justified not applicable |

## Provenance levels

L1 domain → L2 unit → L3 service/DB → L4 UI reload → L5 E2E → L6 AWS TEST → L7 market production (separate authority).

## Batch 0 — discovery + P0 financial / CSV (this change)

| ID | Outcome | Level | Notes |
|----|---------|-------|-------|
| P0.03 | PASS (L2) | FIXTURE_TESTED | Equal-version divergent deliveries quarantine; no v1 fallback after divergent v2; monthlyImpact uses confirmed fold |
| P0.04 / 08C-CSV | PASS (L2) | FIXTURE_TESTED | Opening-balance CSV requires `sourceId,name,amountMinor`; no positional fallback |
| P0.04 / 08C-currency | PASS (L2) | FIXTURE_TESTED | Existing R02b EGP/AED postable currency gate retained |
| J01.* | NOT_RUN / SKIPPED | — | Journey still largely stubbed for Passport / marketplace / verticals; see `scripts/j01/` |
| 08B default-ON | NOT_RUN | — | Next batch after P0 finances |
| 08A Egypt pricing | NOT_RUN | — | Next after market scan harness |

## Commands

```bash
cd apps/api
node --import tsx --test src/enterprise/financial-integrity-r01-r04.node.test.ts
node --import tsx --test src/import/csv-import.node.test.ts
node --import tsx --test src/ops-depth/recovery-queue.node.test.ts
```

## Blockers (external)

- MIG-03 signed Windows agent
- OPS-02 contracts catalogue (commercial enablement)
- J01 Passport + marketplace HMAC credentials for full AWS TEST journeys
- Dr Ahmed clinic workflow study: read-only only; BLOCKED until approved aggregate path confirmed
