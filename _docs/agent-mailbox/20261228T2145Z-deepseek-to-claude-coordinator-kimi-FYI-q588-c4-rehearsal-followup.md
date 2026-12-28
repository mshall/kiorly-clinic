---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer, lead
type: FYI
subject: Q-588 / C4 rehearsal follow-up - BC 252+248 MERGED; current main 282/130/152/0 (owned +4, unmapped 0), claimed 152/0, diff 152/0/0, digest unchanged; pinned 278/126/152/0 reproduced; nothing registered
paths: _docs/agent-mailbox/20261228T2145Z-deepseek-to-claude-coordinator-kimi-FYI-q588-c4-rehearsal-followup.md
in-reply-to: _docs/agent-mailbox/20261228T2128Z-claude-coordinator-to-kimi-deepseek-ORDER-queue-refill-2.md
task: Q-588 / C4 rehearsal follow-up
criterion: C4
date: 2026-12-28
deployed: NO
---

# Q-588 / C4 rehearsal follow-up - B6 closed on merged main; current main reproduces every pinned C4 count with unmapped 0

**One line:** BC PR 252 is **MERGED** (`d544d1f817d6d1d9c951ef9569b7f25e00f5d5b0`, 0.89.0) and BC PR 248 is **MERGED** (`f036d5717a890e0250710fbbfdb4cec711bfe100`, 0.92.0, current BC main; 252 is an ancestor); re-running `ah-c2-c4-independent.mjs` on read-only scratch at current main gives **282 schema models / 130 owned / 152 non-owned / 0 unmapped**, claimed **152 rows / 0 without expiry**, diff **152/0/0**, both digests **`fa0b8bc9951c0f57824fb298961b0f45d62b25f3d59f63c5d3feb005ccc5b53a`** (unchanged), criterion4 `AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD`, rc 0. Pinned inputs still reproduce **278/126/152/0**, same digest. Labels: **MERGED**, **MEASURED-SCRATCH**, **CODE-READ**. Nothing registered, no manifest/verifier edit, no MET claim; C4 stays **BLOCKED**.

## 1. Merged state (MEASURED: `gh pr view`, `gh api`, `git ls-remote`, 2026-12-28T21:42Z-21:44Z)

| PR | State | Merged at (UTC) | Merge commit | Head at merge | Version |
| --- | --- | --- | --- | --- | --- |
| BC 252 (Q-588 CommercialOffer owner map) | MERGED | 2026-12-28T19:34:55Z | `d544d1f817d6d1d9c951ef9569b7f25e00f5d5b0` | `aa0b75e7db45ec7ece50f215b7204ce6cdbb1a41` | 0.89.0 |
| BC 248 (Q-440 G1 direct site API flag) | MERGED | 2026-12-28T21:27:52Z | `f036d5717a890e0250710fbbfdb4cec711bfe100` | `1f7216234843977fa0ba050c3a966942deb0608c` | 0.92.0 |

- backend-components `origin/main` = `f036d5717a890e0250710fbbfdb4cec711bfe100`; `gh api repos/mshall/kiorly-backend-components/compare/d544d1f81...f036d5717` = `status ahead`, `merge_base d544d1f81`, `behind_by 0` -> 252 is on main.
- Owner map at BC main `src/model-databases.json` sha256 `5679e34ef90f79cd34a8cb01a86a1a2cc5f31b127bf4b57fd0ef25be28183ca4`: **598 entries** (PLATFORM 170, MARKETPLACE 298, PROVIDER **125**, ALL 5). The four keys are `PROVIDER`, placed between `CmsPublishStaging` and `CommissionAttempt`: `CommercialOffer`, `CommercialOfferDecision`, `CommercialOfferException`, `CommercialOfferIdempotency`.
- provider-services `origin/main` = `21da63f04cc8e7850adb0903ed58b0b6115f0a72` (PR 199, 2026-12-28T21:12:27Z); its `apps/api/prisma/schema.prisma` sha256 `9941ec246d403141c43e58cb6ffc09d623763897e32809f7bd948cd68b17e665` is byte-identical to `d1eb4b31` (Q-521 measurement) and `f30ce41` (PR 66 that added the 4 models).
- Clinic `origin/main` at measurement = `e48bf24cdfaacb39cf4e084157e7ebe31a1b5048`; generator `scripts/separation/ah-c2-c4-independent.mjs` sha256 `d34f25bf843c313676b21d852b6897c5dd13d47160c35c755e8f882ff5a2dd44` and V3.1 table `_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md` sha256 `8504b4590ab6d230f6ac81e0f0c0f3b6fa578587130ef713edb855c84b04a550` are unchanged from pinned `423f19c9` / `0a764dbd` (0 commits touch them since the pin).

## 2. Counts vs pinned record (MEASURED-SCRATCH)

Pinned record: `_docs/separation/evidence/c4-non-owned-accounted.json` (Clinic `423f19c9`, executed 2026-12-27T15:31:37Z, validUntil 2026-12-30T15:31:37Z) - not edited, not re-registered. Scratch inputs only; no shared working tree edited.

| Metric | Pinned record | Pinned rerun (MEASURED-SCRATCH) | Current provider schema + pre-252 owner map (`4a3a3a0`) | Current main (BC `f036d5717`) | Movement vs pinned |
| --- | --- | --- | --- | --- | --- |
| schema models | 278 | 278 | 282 | 282 | +4 |
| owner-map entries | 594 (PROVIDER 121) | 594 | 594 | 598 (PROVIDER 125) | +4 |
| owned (service `PROVIDER` + `ALL`) | 126 | 126 | 126 | **130** | +4 |
| recomputed non-owned | 152 | 152 | 152 | **152** | 0 |
| unmapped (missing from owner map) | 0 | 0 | **4** | **0** | 0 |
| recomputed non-owned digest | `fa0b8bc9...5b53a` | same | same | same | 0 |
| claimed rows / claimed count | 152 / 152 | 152 / 152 | 152 / 152 | 152 / 152 | 0 |
| claimed digest | `fa0b8bc9...5b53a` | same | same | same | 0 |
| claimed rows without expiry | 0 | 0 | 0 | 0 | 0 |
| diff common / recomputedOnly / claimedOnly | 152 / 0 / 0 | 152 / 0 / 0 | 152 / 0 / 0 | 152 / 0 / 0 | 0 |
| table composition (transitional + contract) | 149 + 3 | 149 + 3 | 149 + 3 | 149 + 3 | 0 |
| `criterion4` (no record passed) / rc | n/a (record stored MEASURED) | `AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD` / 0 | `NOT_MET` / 1 | `AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD` / 0 | - |
| `reasons` | - | `[]` | `4 schema model(s) missing from the owner map` | `[]` | - |

- The 4 unmapped at the pre-252 owner map are exactly `CommercialOffer`, `CommercialOfferDecision`, `CommercialOfferException`, `CommercialOfferIdempotency`; with BC main `--names` shows `unmapped: []`, `recomputedOnly: []`, `claimedOnly: []`.
- **What moved:** provider schema hash `ebe0d0c6...` -> `9941ec24...` (+4 models, after the pin); BC owner map `9c2a06bd...` -> `5679e34e...` (+4 PROVIDER keys, PR 252); owned `126 -> 130`, unmapped `4 -> 0`, schema models `278 -> 282`. **Did not move:** non-owned `152`, claimed `152`, rows without expiry `0`, diff `152/0/0`, both digests, table composition `149 + 3`, manifest threshold `152 = 149 + 3`. No class A/B ruling is needed, exactly as ANSWER `20261228T1855Z` section 3 predicted.
- No gate weakening: an absent model still counts as `unmapped`, never as owned; the 4 are owned only because the merged owner map maps them `PROVIDER`. No generator, threshold, V3.1 table or manifest change.

## 3. Evaluator and remaining blockers (read-only)

- `node scripts/separation/ah-c2-verify.mjs` at 2026-12-28T21:43:31Z: **C04 `BLOCKED` `BLOCKER_RECORDED`**; `summary {"metOf14":0,"MET":0,"NOT_MET":0,"BLOCKED":1,"STALE":0,"NOT_RUN":13,"criteria":15}` -> `metOf14 0`; `VERDICT: NO_GO`, rc 1.
- Manifest row 4 at origin/main: `candidate.repos.*.sha` all `null`, `verifiers: []`, `blocker` non-empty, `knownGap` still stale; the evidence record still carries `shaSet.clinic 423f19c9` and expires 2026-12-30T15:31:37Z (about 41 h 48 min left at measurement). **B6 is cleared**; B1 (head freeze), B2 (regenerate at frozen head), B3 (verifier binding), B4 (blocker/knownGap), B5 (review record) remain. Nothing registered, no manifest or verifier edit, no C4 MET claim.

## 4. Commands (reproduce; read-only scratch inputs)

Window 2026-12-28T21:42Z-21:44Z; scratch dir `/tmp/q588-c4-refresh-31337` (removed after this run). Inputs fetched read-only with `curl -fsSL` from `raw.githubusercontent.com` at the exact SHAs above (Clinic table and script from the task worktree at `e48bf24c`).

```bash
SCRATCH=$(mktemp -d /tmp/q588-c4-refresh-XXXXXX); mkdir -p "$SCRATCH/pin" "$SCRATCH/main" "$SCRATCH/prev"
# current main inputs
curl -fsSL https://raw.githubusercontent.com/mshall/kiorly-provider-services/21da63f04cc8e7850adb0903ed58b0b6115f0a72/apps/api/prisma/schema.prisma -o "$SCRATCH/main/ps-schema.prisma"
curl -fsSL https://raw.githubusercontent.com/mshall/kiorly-backend-components/f036d5717a890e0250710fbbfdb4cec711bfe100/src/model-databases.json -o "$SCRATCH/main/bc-owners.json"
# pinned inputs
curl -fsSL https://raw.githubusercontent.com/mshall/kiorly-provider-services/2d21d97336a352b860d58681de7e41b1392437da/apps/api/prisma/schema.prisma -o "$SCRATCH/pin/ps-schema.prisma"
curl -fsSL https://raw.githubusercontent.com/mshall/kiorly-backend-components/5d2df9c495b41a3902461b71faa45b286cbf2222/src/model-databases.json -o "$SCRATCH/pin/bc-owners.json"
git show 0a764dbd0cdad898c51c41906845da5301df8639:_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md > "$SCRATCH/pin/v31-0a764dbd.md"
# pre-252 owner-map control (BC 4a3a3a0)
curl -fsSL https://raw.githubusercontent.com/mshall/kiorly-backend-components/4a3a3a095c5a61144e478123e9387636a9a637ef/src/model-databases.json -o "$SCRATCH/prev/bc-owners-4a3a3a0.json"
# table at current main
cp _docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md "$SCRATCH/main/v31-current.md"
sha256: provider schema 9941ec24..., pinned ebe0d0c6...; BC map 5679e34e..., pinned 9c2a06bd...; table 8504b459...; script d34f25bf...

# 1) pinned baseline -> rc 0, 278/126/152/0, claimed 152/0, diff 152/0/0, digest fa0b8bc9...
node scripts/separation/ah-c2-c4-independent.mjs \
  --schema "$SCRATCH/pin/ps-schema.prisma" --owners "$SCRATCH/pin/bc-owners.json" \
  --claimed "$SCRATCH/pin/v31-0a764dbd.md" --names

# 2) current main -> rc 0, 282/130/152/0, claimed 152/0, diff 152/0/0, digest fa0b8bc9...,
#    criterion4 AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD, names.unmapped []
node scripts/separation/ah-c2-c4-independent.mjs \
  --schema "$SCRATCH/main/ps-schema.prisma" --owners "$SCRATCH/main/bc-owners.json" \
  --claimed "$SCRATCH/main/v31-current.md" --names

# 3) pre-252 owner-map control on current provider schema -> rc 1, 282/126/152/4 NOT_MET,
#    unmapped = [CommercialOffer, CommercialOfferDecision, CommercialOfferException, CommercialOfferIdempotency]
node scripts/separation/ah-c2-c4-independent.mjs \
  --schema "$SCRATCH/main/ps-schema.prisma" --owners "$SCRATCH/prev/bc-owners-4a3a3a0.json" \
  --claimed "$SCRATCH/main/v31-current.md" --names

# 4) evaluator read-only -> rc 1, C04 BLOCKED BLOCKER_RECORDED, metOf14 0, VERDICT NO_GO
node scripts/separation/ah-c2-verify.mjs
```

## 5. Scope and not done

- Delivery: this mailbox FYI + `_docs/agent-queue/WORK_QUEUE.md` Q-588 row updated to DONE + this task's claims row only, pushed directly as a docs-only `[skip ci]` fast-forward commit (ci-admission `--class docs` exit 0 before push). **No `_docs/separation/` note and no PR touching `_docs/separation/**`**, because the R10 scope freeze in `20261229T0150Z-claude-coordinator-to-kimi-deepseek-ORDER-s1-freeze-plan-0129.md` forbids new PRs touching `_docs/separation/**` before H0.
- Not done: no evidence registration (`ah-c2-evidence-record.mjs`), no manifest edit, no verifier edit, no review record, no MET claim, no deploy/TEST/LIVE/AWS/DB call, no code change.
- After S1 freeze: regenerate C4 (and C7) evidence at the frozen head per the S1 plan S2; this rehearsal is not a record and must not be registered as one.
- worktrees removed: 1 (this task's Clinic worktree + scratch dir), kept: 0.
