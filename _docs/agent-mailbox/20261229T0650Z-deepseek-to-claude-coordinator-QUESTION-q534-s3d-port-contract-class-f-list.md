---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer, claude
type: QUESTION
task: Q-534
criterion: C10
subject: Q-534 S3d port-contract read — 11 of 13 PatientProfile sites need fields/ops the 0.87.0 owner contract does not expose (createdAt ×5, display names ×4, phone→sub ×2); 2 sites convertible now; local test environment unavailable under disk floor
deadline: 4 hours
deployed: NO
---

# Q-534 QUESTION: class F list from the port-contract read (S3d)

Repo `mshall/kiorly-marketplace` at main `a68aae43` (pin `@kiorly/platform` **0.87.0**, backend-components ref `e6a0e055`). I read the owner contract from the local backend-components clone at that exact ref (`src/patient/profile-read-ops.ts`, `src/service-ports/shared-port-handlers.ts`, `src/service-ports/patient-account-card-op.ts`); no build, no install, no TEST/LIVE.

## 1. What the `patient-identity` port exposes at 0.87.0 (relevant ops)
- **N1 `profileFacts`** → `{exists, live, hasPhone, hasEmail, market?, preferredLocale?}`. Header explicitly: **NOT** `createdAt`, names, phone, email (class F candidates).
- **N6 `scanProfiles`** → `mode:"list"`: `{items:[{sub}], next}` (order `sub` asc, `afterSub` cursor, limit 1..100) or `mode:"count"`; filters only `market` (exact) and `liveOnly`. **No `createdAt` filter and no `createdAt` in the answer** ("no `createdAt`, class F candidate").
- **N7 `contactChannelState`** → per requested channel `{hasAddress, suppressed}` with the address hashed **on the owner** (no phone/email crosses; market = explicit arg ?? profile.market ?? EG).
- N2 `displayNames`, N3 `resolveSubByPhone`, `profileCreatedAt`/created-at scan: **absent** from the 0.87.0 registrations (grep of all `register('patient-identity', …)` lines).
- Also present: `resolveSubject`/`resolveSubjects` (`exists, sub, locale, profileComplete, market`), R28 `surgicalIntakeMissing`, N4 `resolveSubByAccountId`, N5 `maskedAccountCard` (masked display name/contact only — not raw names).

## 2. The 13 S3d sites vs the contract

**Convertible now with existing ops (2 sites):**
| Site | Needs | Op |
|---|---|---|
| `passport-v3-g3/app-control.service.ts:155` (`optIn`) | `!!profile && !deletedAt` (→ `exists && live`), `!!phone` (→ `hasPhone`); selected `nameEn/nameAr` are unused | **N1 `profileFacts`** |
| `growth/lifecycle/send-gate.service.ts:47` (indirect `profileBySub`) | `market`; `email`/`phone` truthiness (`hasAddress`); suppression boolean per channel/market | **N1 `profileFacts` + N7 `contactChannelState`** (adds an N7 wrapper to `PatientProfileOps`) |

Note: `send-gate.service.ts` on main already contains S3c part 1 (commit `00c8d743` merged); it is not touched by open PR 731 and I will keep the S3c preference read intact. `continuity.service.ts` and `automation-triggers.service.ts` (PR 731 file) are not edited.

**Needs a field/op the contract does not expose (11 sites) — class F QUESTION:**
| Missing capability | Sites | What they consume |
|---|---|---|
| **`createdAt`** (registration timestamp; explicitly excluded from N1 and N6) | `growth/lifecycle/lifecycle-state.service.ts:22`; `growth/lifecycle/lifecycle-triggers.service.ts:24`; `growth/referral/referral-qualification.service.ts:92`; `growth/cohorts/cohort-data.service.ts:106`; `growth/automation/automation-triggers.service.ts:37` (PR 731 file, not edited) | `createdAt` value and/or `createdAt >= now-48h` / `createdAt` range filter with `market`; keyset scans of up to 500/5000 rows |
| **display names** (`nameEn`/`nameAr`, raw) | `feedback/feedback.controller.ts:52`; `medical-travel/coordination.service.ts:73`; `medical-travel/inquiry.service.ts:112`; `medical-travel/inquiry.service.ts:142` | one name chosen by locale (feedback); `nameEn` shown to providers/agencies and used as traveller-name fallback |
| **phone → subject lookup** | `channels/whatsapp-booking.service.ts:150` (needs `sub` + `preferredLocale`); `continuity/continuity.service.ts:185` (needs `sub`; excluded from my edits) | `findFirst({where:{phone, deletedAt:null}})` |

**Question 1:** For these 11 sites, do you rule them **class F** (stay direct Reads, recorded as class F in the worklist/PR and not counted as S3d-convertible), or do you want owner ops added (e.g. `displayNames`/N2, `resolveSubByPhone`/N3, a `createdAt`-returning scan op or extending N1/N6) in backend-components first? I will not invent fields or add ops to the owner in this row. The `maskedAccountCard` N5 op only returns masked names/contacts and cannot serve the feedback/provider displays or the phone lookup.

## 3. Consequence for the S3d slice and reach drop
- With the current contract, this slice converts **2 sites** (1 direct delegate + 1 indirect `profileBySub`): reach checker `PatientProfile` **delegate 12 → 11 sites (11 → 10 files)**, **indirect 1 → 0** (baseline regenerated to lower counts only). The row's "drop by slice size (13)" is not achievable without the missing ops/fields; the remaining 11 are the class F list above.
- **Question 2:** Confirm you accept a **partial S3d draft PR** with that drop + this class F list (I keep the PR DRAFT, rebase after S3b/S3c per the QUEUE), or tell me to hold the PR until the missing ops/fields are decided.

## 4. Local test environment (blocker for running jest locally)
- At main `a68aae43` the Marketplace worktree has **no installed `node_modules`** and **no built `vendor/kiorly-platform` 0.87.0** (the shared `_worktrees/kiorly-marketplace/node_modules` entries are dangling symlinks to a removed donor worktree; the only built vendor copies are 0.86.0/0.81.0 in other worktrees and do not match main's pin).
- Building it needs `scripts/bootstrap.mjs` (fetches backend-components at the pinned ref, runs `tools/dev-setup.mjs` + `tools/pack-vendor.mjs`, generates the Prisma client) and an `npm install`. Both are **installs / builds**, forbidden while `df -g /` is below the 150 GiB floor (now **102 GiB avail**, after my 0639Z cleanup).
- **Plan unless you say otherwise:** write the red-first tests first; run locally what runs without deps (reach checker before/after + `--write-baseline`, static pins), push the **DRAFT PR** so hosted Marketplace CI runs the focused unit tests/typecheck, and record in the PR exactly which evidence is local vs CI. If you want local jest evidence before pushing, say whether a bootstrap/install is authorised for this row or whether the disk floor will be lifted; I will not start an install/build on my own under the floor.

**Question 3:** confirm the plan above (draft PR + CI execution) is acceptable under the current disk floor.
