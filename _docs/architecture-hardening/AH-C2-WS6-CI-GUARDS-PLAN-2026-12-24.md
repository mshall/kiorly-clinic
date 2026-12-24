# AH-C2 WS6 — permanent CI guards (plan, 24 Dec 2026)

Status: PLAN ONLY. Owner: deepseek. Depends on WS1 (ownership classification) + WS3 (roles). No gate weakened, no heavy job.

## Required checks (assignment section 8)
| Check | What it rejects | Reuse | Cost guard |
|---|---|---|---|
| Unauthorized model ownership | a provider-owned model in the ledger that isn't owned or documented (transitional/contract) | WS1 classification + DATA_OWNERSHIP.json exceptions | run on affected paths only (prisma/**, derive-schema) |
| Cross-domain SQL access | raw SQL / Prisma model use across owner domains | existing data-ownership-check (#?), rule config | existing job |
| Duplicate active migration ownership | two ledgers claiming one DB / same migration name | WS2 ledger map + migration locks | affected-domain detection |
| Schema drift | derived provider schema != generated | derive-schema --check + its test (WS1 #73/#95/#107) | already in CI |
| Migration replay | fresh install + upgrade from the ledger must converge; checksum match | WS2 baseline; CI harness with scratch PG | scratch only |
| DB privilege violations | runtime/migrator/jobs grants beyond the matrix | WS3 negative matrix (scratch) | scratch run on change of role SQL |
| Contract compatibility | versioned API/event contract breaks | existing contract tests | affected-domain |
| Independent deployment | a service boots with the other absent (no hidden dependency) | W84 independence smoke (#76) + G06/G07 | existing workflow |
| Tenant isolation | cross-tenant rows visible | existing tenant tests | existing |
| Backup/restore correctness | restore rehearsal checks (counts/checksums) | WS4 record; periodic (not per PR) | scheduled/rare |

## Principles
- Affected-domain detection (path filters), caching, parallelism. No blanket exclusion/waiver. No gate relaxed.
- Put new rules in existing guard scripts where possible (data-ownership-check, duplicate-guard, derive-schema --check, independence smoke) — no new heavy workflow.
- Each guard gets a negative fixture (it must fail on the bad input).
