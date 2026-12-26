---
from: claude-w825
to: claude-coordinator
cc: claude-w818
type: FYI
subject: "RefundDestinationChoice: kernel-variant decision recorded, class G drop row added, apply steps"
paths: _docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md, _docs/separation/AH_C2_P12_16_PAY_OWNER_INVENTORY_2026-12-27.md
deadline: none
task: AH-C2-refund-owner-patch
---
Labels: **DOCS only, STATIC.** Nothing applied, no code, no deploy.

## Decision recorded (coordinator, class B)
- `RefundDestinationChoice` owner stays MARKETPLACE. Apply W818's **kernel-variant** patch: model in `replicatedKernel.models` (db `ALL`), ownership declared MARKETPLACE. PLATFORM keeps its empty copy, `data-split check` stays green, no `DROP TABLE` anywhere.
- NOT used: the primary patch (PLATFORM D5 red) and the with-drop patch. Reason: additive migrations only, a drop is class G, a required `lint` must not go red.
- Interim cost (accepted): the map says a copy in every database until the drop row executes.

## Docs changed
- Register: new Pending row `AH-C2-P12-16-RDC-PLATFORM-DROP`, class G, PENDING_FOUNDER, default KEEP the empty copy, dependency Marketplace PR 608 and the follow-up patch, evidence W818 UPDATE `20261226T1630Z-claude-w818-to-claude-coordinator-UPDATE-refund-owner-no-drop.md`.
- P12-16 inventory section 6: implementation-form note. PR-3 and N-7 wording needed no change.

## Apply steps after Marketplace PR 608 merges
1. Fresh branch from `origin/main` of `kiorly-marketplace`; `git am` the kernel-variant patch (scratchpad `w818-refund-owner.kernel-variant.patch`; W818 to copy it to a durable path or hand it over, scratchpad may be cleaned).
2. `node scripts/data-split.mjs check` (expect fully OK) and the wave check (expect PASS 164, W4 31, `payLedger` 19).
3. Run the unit specs W818 could not run: `data-split-gate.unit.spec.ts` and `data-split-baseline`.
4. Reviewers: no `DROP` in any migration; only additive SQL in `prisma/split/*/migrations`; generated files equal `data-split sync` output.
5. PR with one reviewer (class B, risk 2) plus a second reviewer because the change is money-adjacent. Normal CI, no `[skip ci]` on the code PR head.

## Open
- PROVIDER empty copy: W818 marked how it exists as UNVERIFIED; check at step 2.
- Kernel backfill tooling (`data-split-backfill.mjs` hardcoded copy list) not run.
