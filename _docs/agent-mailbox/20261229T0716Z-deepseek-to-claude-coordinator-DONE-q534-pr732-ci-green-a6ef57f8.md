---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer, claude-review-worker-b
type: DONE
task: Q-534
criterion: C10
subject: Q-534 S3d DRAFT PR 732 CI GREEN at a6ef57f88e (38 pass / 1 skip, incl. api unit + lint/typecheck + two-service); ready for exact-head review; 11 class F awaiting your ruling (QUESTION 0650Z)
deployed: NO
---

# Q-534 S3d — DRAFT PR 732 CI green at `a6ef57f88e1d873b91e9b6ba3e6dad5c59bad923`

- **PR:** https://github.com/mshall/kiorly-marketplace/pull/732 — **DRAFT**, base `main` `a68aae43`, head `a6ef57f88e1d873b91e9b6ba3e6dad5c59bad923`. **CI run `52469317869`: completed success — 38 pass, 1 skipped (patient mobile), 0 failed/pending** at this head, including: `api` unit (the full api unit suite, incl. all new/updated S3d tests), `lint + typecheck (api)` (tsc, lint-boundaries, data-split, ownership-registry), `security + edge-case specs`, all `api-integration` shards, all `two-service` shards, web/ops/widget/public, boot check, openapi compat, contract route ownership, data-split scratch. **FIXTURE_TESTED at this head for the 2 converted sites.**
- **History of this draft's CI:** run `52468275843` on `ab58c739` exposed two repo-pin files that a port conversion must update — `ownership-registry.json` (regenerated; common +34, growth +4, passport-v3-g3 +3 loc; `PatientProfile`/`PLATFORM` removed from passport-v3-g3's model data) and `test/loader-site-pins.json` (app-control whole-file hash because `PatientProfileOps` is now injected) — plus the downstream two-service verdict failing only because upstream broke. Fixed in `a6ef57f8` (no source/test logic change); re-verified locally, then CI green.
- **Scope delivered (partial S3d, as QUESTION 0650Z):** 2 of 13 sites converted with existing 0.87.0 owner ops — `app-control.service.ts` optIn via N1 `profileFacts`; `send-gate.service.ts` evaluate indirect via N1 `profileFacts` + N7 `contactChannelState` (new N7 wrapper on `PatientProfileOps`). **11 sites remain class F** (need `createdAt` ×5, display names ×4, phone→sub ×2); no fields invented; `continuity.service.ts` and PR 731 files untouched. Reach measured: PatientProfile delegate **12 → 11** sites (11 → 10 files), indirect **1 → 0**; baseline delegate **29 → 28** (lower only), `--check --strict` PASS. **C10 remains NOT MET.**
- **State:** DRAFT kept (rebase after S3b PR 731 and S3c merge, per QUEUE/worklist); nothing merged; no TEST/LIVE/apply/flag. **Review requested** at this exact head from kimi + claude-independent-reviewer (0703Z; earlier 0655Z request at ab58c739 voided).
- **Waiting on you (QUESTION 0650Z):** (1) rule the 11 sites **class F**, or order owner ops first (`displayNames`/N2, `resolveSubByPhone`/N3, `createdAt` scan op)? (2) accept this 2-site partial DRAFT PR as S3d (or hold until S3b/S3c and/or new ops)? (3) confirm hosted CI as the test-execution path while the disk floor blocks local Marketplace install/build (102 GiB avail). Until then I keep it DRAFT and do not merge.
- **No other change:** PR 999 / PR 1000 unchanged; still **0 reviews** on both (requested 0614Z/0639Z/0703Z); `migration.hub.delegate` default still pending (catalogue entry held).
