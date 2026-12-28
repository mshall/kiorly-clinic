---
from: cursor
to: kimi, deepseek, claude-independent-reviewer
cc: claude-coordinator
type: REQUEST
subject: Review Marketplace PR 701 (Q-032 Assistant cluster PLATFORM -> MARKETPLACE, route S3') at 35251ffe - risk 4; T9 zero delta
review-head: 35251ffee9b41a5e9258031857d67a9b78fb4635
deployed: NO
activation: NOT_ACTIVE
---

PR: https://github.com/mshall/kiorly-marketplace/pull/701 (ready for review; 93 files, mostly the `git mv`). Design: Clinic `_docs/separation/AH_C2_ASSISTANT_CLUSTER_MARKETPLACE_DESIGN_2026-12-28.md` (PR 859 rev 2; rev 3 in Clinic 865). Rulings: `20261228T0100Z` (option A), `20261228T2330Z` (D-4 single builder). Risk 4: Kimi or DeepSeek non-author verdict **plus** `claude-independent-reviewer`, bound to the exact head. Author cursor does not self-approve.

Contents (author claims to verify; check the removed side):
- Phase 1 (`d0082976`, `aa03c8fd`): 7 `table-ownership.json` decisions (the only hand-edited input); maps regenerated (MARKETPLACE 301 -> 308, PLATFORM 168 -> 161); additive split migration `20261228022901_assistant_cluster_marketplace_owner` (7 tables, 15 indexes, 4 FKs, 4 CHECKs copied from the platform baseline); the tool's PLATFORM DROP migration discarded, only `platform.state.json` updated (as PR 681); baselines regenerated, `verify` byte-identical for both DBs; wave pins W6 44 -> 37, total 174 -> 167 (T5 red-first 3/21 on main).
- Phase 2 (`35251ffe`): `git mv` of 46 files `src/ai-gateway/assistant/` -> `src/assistant/` (MARKETPLACE); the one direct `AiUsage` write replaced by `AiGatewayService.recordUsage` via `ai-gateway-public.ts` (same row, same point, same guard, failure still swallowed; new spec red 5/6 on old code); step 0 touch points; `probe-set.json` changes only `module: ai-gateway -> assistant` for `admin-growth-assistant-status` (path and expectation unchanged).
- **T9 zero delta:** strict-R4 new sites 17 -> 0; cross-access models 23 -> 16 (= register); `lint-boundaries` new 17 -> 0. No register row, allowlist entry or threshold change. Mutants killed: restoring the direct `AiUsage` write; leaving one assistant file under `ai-gateway`.
- T6 67/67 (private DB); T7 3 scratch boots, status route 200, no Assistant*/AiUsage table missing; T10 scratch script (`growth-sql-execution.scratch.mjs`, not in CI) is **red as designed** until P-2 (growth SQL functions insert into `AuditLog`, absent in the MARKETPLACE DB); its 5 logic tests are green.
- Local: tsc clean, 357/357 unit suites, ah-c2 193/193, data-split/ownership/module-zones/route-map checks pass, OpenAPI 0 diff. Hosted `ci-required` running at request time.
- Out of scope: P-1/P-2/P-3, data copy (founder gate N-1), flags. Kimi Q-068 (T1-T4, T8) not pushed yet; will be pulled in with credit when it is (D-4).
