# Architecture and data flows (Part A section 01 as qualified by ps-08)

Six responsibilities are modules with versioned APIs, not six deployments: Identity (authenticates accounts), Health Vault (patient-accessible documents), Connect (relationships), Consent (scoped grants), Care (bookings and service requests), Pay (financial truth). Direct care never depends on Marketplace availability.

```mermaid
flowchart LR
  subgraph Clinic[Clinic product - one deployment]
    PI[passport-identity: claims, recovery] --- PP[passport-portal: portal, codes, inbox]
    CARE[Care: appointments, encounters] --- VAULT[Vault and released reports]
    CONS[Consent: scoped grants - ps-04]
  end
  ENG[(@kiorly/patient-identity engine 0.6.0)] --> PI
  MH[Migration Hub] -- local records only, zero activations --> PI
  PP --> PUB[Public portal /p/:slug - allow-list projection]
  CARE -- direct booking --> PAY[Kiorly Pay journal - marketplace repo]
  MKT[Marketplace discovery - flag/launch state] -. only when launch state allows .-> CARE
  CONS -- scoped, expiring, revocable --> VAULT
  PI -- revocation order: sessions, shares, downloads, caches, exports, jobs --> VAULT
```

## Data flow of the reference journey
```mermaid
sequenceDiagram
  participant R as Reception
  participant C as Clinic
  participant P as Patient (no smartphone, then claims)
  participant B as Second clinic
  participant M as Marketplace (discovery)
  R->>C: import history, register walk-in (local record, no account)
  P->>C: claim (neutral response, masked confirmation, affirmative link)
  C-->>P: released report (after release only)
  P->>C: direct booking, sandbox invoice
  B->>C: request demographics + one report
  P->>C: approve demographics only; grant temporary report view to a named clinician
  Note over R,C: reception never sees the report
  P->>C: revoke -> revocation order -> every surface denies
  M->>P: discovery for ONE synthetic district; patient opts in; lab booked; result; return
  M->>M: pause discovery -> new discovery bookings denied; existing bookings and direct care keep working
```

## Where each guarantee is enforced and proven
| Guarantee | Enforced by | Proven by (ps-08) |
|---|---|---|
| Import never activates or links | engine `importHistoricalRecords`, Migration Hub guard | ENGINE journey J01, reconciliation test on 20,000 rows |
| Neutral claim response, affirmative link | engine ClaimEngine, Clinic `passport-identity` | ENGINE J02, J09, J10 |
| Revocation reaches every surface | engine revocation order, consumers (ps-04, not yet wired) | ENGINE J05; PRODUCT UNVERIFIED |
| Reception never sees a report; payer never views clinical | Consent (ps-04), role guards | MODEL truth table; PRODUCT UNVERIFIED |
| Direct care independent of discovery | launch state, no dependency | MODEL launch table + simulator invariants |
| Commission only for first marketplace booking | Marketplace commission calculator | real-calculator truth table (32 rows) |
| Expand-compatible schema, tested rollback | additive migrations | drill: 21 checks on private Postgres |
