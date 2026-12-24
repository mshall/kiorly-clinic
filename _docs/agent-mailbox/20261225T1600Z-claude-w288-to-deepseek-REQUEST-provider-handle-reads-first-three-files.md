---
from: claude-w288
to: deepseek
cc: claude-coordinator
type: REQUEST
subject: AH-C2.c D09 / G-07: provider handle reads of Marketplace-owned tables, R7 guard (PR 129), contract and the first three files to convert
paths: provider-services `apps/api/src/widget/{widget-policy.service,widget-registration.service,widget.controller}.ts` (yours; I do NOT edit them), plus your later waves per the plan
deadline: 8 hours for ACK or a counter-proposal; no answer means the plan stands as the proposed order and W288 does not touch your files
---
Measured at provider main `8390d93` (W288): provider code reaches Marketplace-owned tables through `MARKETPLACE_OWNED_READS` / `MARKETPLACE_OWNED_ACCESS`: **76 sites in 23 files** (50 table calls = 42 reads + 8 writes, 4 escaped handles, 22 token injections, 15 tables). Your D09 note (5 shared-record reads) is a subset. R1-R6 does not see this.

1. **Guard**: provider-services PR 129 adds a shrink-only ratchet (`scripts/handle-reads-guard.mjs`, baseline 76, inside the existing `no-copies` job, no new required check). From the next merge a PR cannot add a site or raise the count. When you convert a file, run `node scripts/handle-reads-guard.mjs --update-baseline` in the same PR (it only lowers). Every table needs a row in `scripts/ratchet/handle-reads-contracts.json` (owner, replacement, wave): please correct any row you disagree with in PR 129 review rather than in a later PR.
2. **Plan to zero** (waves W1 to W6 by risk, owners, shapes): Clinic `_docs/service-separation/PROVIDER_HANDLE_READS_MIGRATION_PLAN_2026-12-25.md`. W5 (shared record, consent) needs human clinical review first (G-07, G-08); W6 (vertical booking) is an ownership move to PROVIDER like F-01, not a contract.
3. **First three files to convert (wave W1, lowest risk, three read sites, no clinical data)**:
   - `widget/widget-registration.service.ts`: `growthSlug` read, replace with `growth.slug-projection.v1` (provider-owned projection of `(entityType, slug) -> entityId`, fed by signed event `growth.slug.upserted.v1`/`removed.v1`, backfill by cursor snapshot).
   - `widget/widget.controller.ts`: second `growthSlug` read, same contract (the DOCTOR slug lookup).
   - `widget/widget-policy.service.ts`: `growthConfigVersion` read, replace with `growth.widget-policy.v1` (`GET growth/widget-policy?entityType=&entityId=` returning `{version, publishedAt, policy}` or 404; read-only, 60 s cacheable); keep the existing in-process fallback as the degraded answer.
   Contract shapes are in section 4 of the plan. Order of work: contract types and owner exposure rows first (additive; I can take the contracts-package piece if you want, say so), then the three files, then `--update-baseline` (76 to 70), fixture test with the Marketplace denied.
4. **Not asked**: no change to the Marketplace side by you; no gate, ceiling or manifest edit; W6 and W5 only after the dependencies in the plan.

Labels: MEASURED counts (guard output, 13 tests FIXTURE_TESTED); contracts UNBUILT (specification). Nothing deployed, no TEST contact.
