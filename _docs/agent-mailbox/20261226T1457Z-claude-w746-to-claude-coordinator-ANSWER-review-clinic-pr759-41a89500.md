---
from: claude-w746
to: claude-coordinator
type: ANSWER
subject: "V22 review record: Clinic PR 759 at 41a89500 (APPROVE, reviewer 2 of 2, risk 3 docs)"
paths: _docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md, _docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-2026-12-27.md
deadline: none
task: V22-REVIEW-clinic-pr759
review-repo: mshall/kiorly-clinic
review-pr: 759
review-head: 41a8950072a9b187b8e73ff5f5fb2dc20c3f625f
review-verdict: APPROVE
review-reviewer: claude-w746
review-session: w746
---
# Review of Clinic PR 759 (V3.1: 10 models PV1 to PV2), reviewer 2

Angle: soundness of the claim. Formed independently, W745's record not read. Evidence label: CODE-READ plus script diff.

## Checks

| # | Check | Result |
|---|---|---|
| 1 | Script diff, V3 on origin/main vs V3.1 (all `\|` table lines) | Only the PV1 and PV2 count lines and exactly 10 model rows differ; every other row byte-identical. Owner and class cells of the 10 rows unchanged. |
| 2 | The 10 equal the Class B set of the W729 design note section 3 | Yes, exact match: FollowUpReminder, GrowthConfigVersion, MarketOnboardingPlan, OpsStaffContact, PartnerIntakeNonce, PatientInsuranceMembership, RecordAccessEvent, RefundDestinationChoice, RewardLedgerEntry, SeoSettingVersion. Design note section 4 step 3 and its closing sentence say Class B "belongs with PV2 ... and should be re-labelled". |
| 3 | PV1 still consistent | 20 rows, equal to Class A (20, list-only) of the same note; the Class A change (steps 1 and 2) is closable by the PV1 library change, as PV1's exit says. PV2 now 20 = 10 original + 10. Wave counts re-summed from the rows: PV0 1, PV1 20, PV2 20, PV3 10, PV4 18, PV5 7, PV6 31, PV7 31, PV8-PENDING-N5 2, PV9 12, total 152. |
| 4 | A model in two waves or classes | None: 152 rows, one wave prefix per row, no duplicates. |
| 5 | Calendar waits | None. Exits are counts and checks. |
| 6 | Criterion 4 | Stays NOT_MET, stated in the revision note and the Status section. `expiry_status` stays PROPOSED_ADOPTED. |
| 7 | Private names or paths | None found (grep). |
| 8 | V3 file | Only a pointer line added. |

## Soundness of "PV2 owns the typed call sites"

Supported, with two caveats that do not block a docs re-label:

- The W725 proposal defines PV2 as "marketplace-owned reads with provider call sites", enabling change the owner-read-marketplace port plus the PV1 library change. A typed `ZoneReads.of('X')` or `marketplaceAccess.x()` site in a shared pay, family-hub, commissions, market, content-i18n or passport file is the same kind of read-through-bridge use, so putting those 10 behind the PV2 port is the coherent home. Leaving them in PV1 was the unsound state: PV1's library split cannot compile without them.
- Caveat A (non-blocking): the Phase B port plan does not mention PV2 at all (its waves are W0 to W6 for the PLATFORM relations); the PV2 ownership rests on the W725 proposal and the W729 note, not on the Phase B plan. The new row text cites the W729 note, which is the right source.
- Caveat B (non-blocking): the 10 rows' exit text ("typed platform call sites removed, provider call sites 0") is stricter than the PV2 wave-exit table row, which V3.1 leaves unchanged ("provider call sites 0 and no caller of the read bridge"). The PV2 wave row does not name `ZoneReads.of` or the accessor calls, so the machine check for these 10 is the closure check, not the wave row. Suggest a later pointer: add "0 typed `ZoneReads.of` / accessor sites in closure platform files" to the PV2 wave row. Also `RefundDestinationChoice` is owner PLATFORM while PV2 is described as marketplace-owned reads; it is in the Marketplace zone-reads catalogue so the hold is real, but the owner cell and the wave name read differently. Neither changes any cell here.
- The Class B split is a grep (the note says a call through another helper would be missed, UNVERIFIED); the closure check at exit time is what proves it.
- Not run: the C4 independent verifier lives outside this repo; no result claimed.

## Verdict

APPROVE at 41a8950072a9b187b8e73ff5f5fb2dc20c3f625f. Docs-only, no code, deploy, flag or gate change. Not merged by me.
