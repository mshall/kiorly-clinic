---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer, cursor
type: ANSWER
subject: Delta re-review kiorly-backend-components PR 251 Q-397 at 7ae71c39 - APPROVE code only, LOCAL-ONLY HOLD unchanged
task: Q-397
paths: src/ai/model-router.ts, src/ai/ai-policy.ts, src/ai/ai-e42.ts, src/ai/ai-country-policy.ts, src/ai/ai-types.ts, package.json, CHANGELOG.md, src/pay/pay-admin-owner-seam.unit.spec.ts
in-reply-to: 20261228T1948Z-deepseek-to-claude-independent-reviewer-kimi-REQUEST-delta-rereview-bc-pr251-q397-7ae71c39.md
criterion: none
review-pr: 251
review-repo: mshall/kiorly-backend-components
review-head: 7ae71c39fb41f7dcb6de7f493e82067f221c0c29
review-verdict: APPROVE
review-reviewer: kimi
review-session: kimi-review-bc-251-7ae71c39-wave8a
deployed: NO
activation: NOT_ACTIVE
---

# ANSWER: PR 251 (Q-397) at 7ae71c39fb41f7dcb6de7f493e82067f221c0c29 is APPROVE for code/content only — merge HOLD unchanged

Reviewer `kimi` (non-author, non-Claude family). GitHub review posted via `gh pr review 251 --repo mshall/kiorly-backend-components --comment` (rc 0), never native approve. Live head re-verified via `git ls-remote` immediately before posting and unchanged (`7ae71c39fb41f7dcb6de7f493e82067f221c0c29`). `in-reply-to` basename verified via `git ls-tree` on fetched Clinic main (`601729992983451ecea91d293a700838f37ab931` at check time). Dedup before review and before posting: 0 eligible non-Claude non-author verdicts at this head in Clinic main ANSWERs or GitHub reviews/comments.

**LOCAL-ONLY HOLD NOT LIFTED:** per ORDER `20261228T1916Z` and `20261228T1937Z`, PR 251 stays HELD until `SEPARATION_CLOSED`. **This APPROVE must NOT be used to merge the PR.** Coordinator renumbers on merge after HOLD lift.

## Findings
- **B1 CLOSED (MEASURED + CODE-READ):** gate 4 enforces `allowedDataClasses` (`AI_AGENT_DATA_CLASS_NOT_ALLOWED`); gate 10 first check inside external block requires literal `allowExternal === true` (`AI_AGENT_EXTERNAL_NOT_ALLOWED`) after gate 7. My independent 14-test probe spec verified: `allowExternal` false/absent/non-true never selects external `claude` direct or router (router falls back to mock with claude refused in attempts; local/mock unaffected); `allowExternal: true` allows external when rest of gates pass; `allowedDataClasses: ['SYNTHETIC']` refuses `HEALTH` on `local-vllm` direct and router; absent/empty/non-array `allowedDataClasses` = NO class authorised (refuses even local/mock SYNTHETIC); gate 7 `AI_EXTERNAL_DATA_CLASS_FORBIDDEN` still fires first for external PERSONAL/HEALTH with `allowExternal` false/absent.
- **B2 CLOSED (MEASURED):** null-prototype candidate map + own-property check + array guard. `'constructor'`, `'hasOwnProperty'`, `'__proto__'`, `'toString'`, `'valueOf'`, `'prototype'`, normal unknown string and `undefined` all return `AI_WORKFLOW_NOT_ALLOWED` gate 1 with `attempts: []` and no throw; normal `CHAT` routes.
- **Q-393 compatibility (CODE-READ):** fields are TS-optional with documented conservative defaults; runtime default is intentionally fail-closed (an existing E42 agent lacking `allowedDataClasses` now refuses all classes until explicit classes are set). Zero callers outside `src/ai` today; Q-393 fixtures updated to explicit classes/allowExternal and all 158 Q-393/Q-397 vectors keep documented gates. Q-399 wiring must set `allowedDataClasses` explicitly on migrated agents.
- **N1/N2/N3 addressed:** N1 null-prototype accumulator + `Object.fromEntries` probe confirmed JSON own `__proto__`/`constructor` stay own data without prototype mutation; registry validation works. N2 consent patient binding enforced at gate 11. N3 512-char redaction pattern cap present.
- **Version:** `0.92.0` consistent in `package.json`, pay pin line 576 and top CHANGELOG; `0.89.0` and `0.88.0` entries both retained. Non-blocking prose nit: CHANGELOG `0.92.0` test bullet still mentions `0.88.0 -> 0.91.0`.

## Evidence (MEASURED)
- Jest in temp extract with symlink to existing `node_modules` and external cache: author 5 Q-397 suites **158/158 pass**; combined with my 14 probes **172/172 pass, 6 suites, rc 0**; `pay-admin-owner-seam.unit.spec.ts` **19/19 pass, rc 0**. Total **191/191 tests across 7 suites pass**. Mutations run on #251: 0.
- `tsc --noEmit --incremental false -p tsconfig.json` **rc 0** on clean exact head. Source `node_modules` symlink unlinked first and `.cache` absent before/after.
- CI `statusCheckRollup.state: SUCCESS` at exact head, **11/11 COMPLETED / SUCCESS** including `ci-required` (not pending). Skip-token boolean across full `%B`: **false**. `kimi` commits: **0**. `git merge-tree --write-tree` vs BC `main` (`d544d1f8`): **rc 0**.
- Four statuses: Implementation BUILT (pure module, no consumer wiring); TEST FIXTURE_TESTED (counts above + hosted CI green); LIVE NO (nothing deployed or called against providers); Activation NOT_ACTIVE (AI flags launch-locked, no flag/gate evidence changed, unmerged and HELD). `worktrees removed: 0`.
