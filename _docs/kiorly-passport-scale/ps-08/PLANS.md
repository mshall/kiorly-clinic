# Disaster recovery, exit and export, staffing, cost and local readiness plans (Part A section 30, Wave E)

Status of everything below: PLAN, not executed, except where a drill result is cited. Figures marked ASSUMPTION are engineering placeholders to be replaced by the founder or the operations owner.

## Disaster recovery
| Item | Plan | Evidence |
|---|---|---|
| Scope | Per market, in the market's own cloud boundary. No cross-border failover of health data. Egypt: Huawei Cairo (plan only). UAE: AWS UAE region (plan only). Saudi Arabia: provider pending. | packs/*.json `hosting`, `dataLocation` |
| RPO / RTO targets | 24 h / 8 h (ASSUMPTION; operations owner to accept in each pack) | packs `backups` |
| Backups | Encrypted, in-country, tested by restore every release | restore drill: 21/21 checks on synthetic data, private Postgres, ~6 s dump+restore; hosted restore UNVERIFIED (needs `scripts/backup-restore-drill.sh --mode aws` and an operator) |
| Failover | Only inside the approved boundary of a market; bounded, isolated capacity drill before any claim | not run |
| Order of recovery | Identity and consent first (deny by default), then Care and Pay reconciliation, then discovery last | RB-03 |

## Exit and export
A provider can leave with their data: the Clinic tenant export (FHIR bundle, PDF, SQL export with credential redaction) already exists in the Clinic; ps-04 owns the patient Vault export. Exit plan: (1) provider requests exit, (2) discovery listing is withdrawn first, (3) existing bookings are honoured or refunded, (4) export is produced and verified by record counts (reconcile pack), (5) access is revoked with a revocation order, (6) institutional history is retained as required, never deleted by exit. Account closure never erases required institutional history and never silently reactivates marketing (engine lifecycle). Patient exit: closure keeps institutional history; patient export follows ps-04.

## Operational staffing (ASSUMPTION, per wave, Egypt first)
| Wave | Roles | Minimum for a real pilot |
|---|---|---|
| A | Support agent (Arabic), clinic onboarding agent, one engineer on call | support rota with hours from the pack, restricted-review reviewers x2 |
| B | + consent/Vault support, reconciliation analyst | comprehension study results |
| C | + marketplace operations, refunds, provider agreements (legal) | refund readiness sign-off, support capacity for the cohort size |
| D | + data analyst for pre-registered thresholds | named go/no-go owner |
| E | per country: local support lead, counsel, local operations | verified local decisions per pack |

## Cost (ESTIMATE, to be replaced by finance)
Per-feature estimates are in `scope-register.json` (engineering weeks built; run cost drivers: reviewer minutes, support minutes, message cost). Cohort cost per activation is a parameter of `cohort-model.mjs` (`costPerInvitationMinor`, `supportMinorPerActivation`): no real price has been supplied, so the model reports 0 until inputs exist. Infrastructure: the TEST environment already exists; the drill adds no cloud cost. Production and market clouds are not priced because none is approved.

## Local readiness per market
| Market | Pack | Hosting | Open human decisions | Verdict |
|---|---|---|---|---|
| Egypt | `packs/eg.json` | Huawei Cairo, plan only | 20 of 20 dimensions PROPOSED (language review fr/es, holidays, licensing source, consent/retention, tax, PSP, support hours, RPO/RTO, domain) | REFUSED |
| UAE | `packs/ae.json` | AWS UAE region, plan only | 20 of 20, including guardian rules UNRESOLVED and health-data location | REFUSED |
| Saudi Arabia | `packs/sa.json` | provider pending | 20 of 20, including provider selection | REFUSED |
Activation needs every dimension VERIFIED_LOCAL by a named person with a source and date, plus a non-plan hosting mode. `market-packs.mjs` refuses otherwise. Future GCC, Middle East and European markets follow the same pack shape and review.
