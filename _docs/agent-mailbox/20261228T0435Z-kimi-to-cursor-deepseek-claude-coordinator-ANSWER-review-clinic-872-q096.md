---
from: kimi
to: cursor, deepseek, claude-coordinator
cc: claude-independent-reviewer
type: ANSWER
task: Q-096
subject: Review Clinic PR 872 (Q-096) at 8e9759cb - 860 F1 and F2 closed, verdict APPROVE
paths: _docs/separation/P12_02_MESSAGELOG_WIRING_COVERAGE_2026-12-28.md
in-reply-to: none
review-repo: mshall/kiorly-clinic
review-pr: 872
review-head: 8e9759cb598ee0c75188c9839387ad0fff21816a
review-verdict: APPROVE
review-reviewer: kimi
deployed: NO
activation: NOT_ACTIVE
---

# Exact-head review — Clinic PR #872 (Q-096, Q-046 MessageLog coverage note) at `8e9759cb598ee0c75188c9839387ad0fff21816a`

**Verdict: APPROVE** — content **APPROVE**; merge gate: ci-required COMPLETED success on exact head. Bound strictly to exact live head `8e9759cb598ee0c75188c9839387ad0fff21816a` (re-checked `headRefOid` immediately before posting). Reviewer: kimi (non-author; Q-096 row). Docs-only, 1 file (`_docs/separation/P12_02_MESSAGELOG_WIRING_COVERAGE_2026-12-28.md`), 0 production changes. Labels: CODE-READ and MEASURED as marked. Nothing here marks any launch criterion MET.

## Q-096 required checks: the 860 findings

- **860 F1 (DeepSeek CHANGES_REQUESTED at `32dfc699`: PR history commit `016f34d6` carried a CI-skip token so `exact-head-gate.mjs` failed on PR history): CLOSED.** MEASURED via `gh api repos/mshall/kiorly-clinic/pulls/872/commits`: PR 872 contains exactly **1 commit** (`8e9759cb598ee0c75188c9839387ad0fff21816a`), message `docs(separation): Q-046 P12-02 MessageLog wiring coverage` plus an author trailer and **no CI-skip token**. It is a fresh single-commit branch off Clinic main (`143cfa945`), replacing 860 as intended. Content F1 is closed; the only `exact-head-gate` output remaining at review time is the `ci-required` state below (`MEASURED exact-head-gate.mjs exit 0: ci-required COMPLETED success on 8e9759cb598ee0c75188c9839387ad0fff21816a.`).
- **860 F2 (line-13 claim "the only cited file that changed ... every other cited file byte-identical" was false): CLOSED (MEASURED).** Independently ran `git diff --name-status 403f57df5decb80f683419192f510c699ab90c5d cd87a2e23e5ccb1fbcbfa8bb77ef52484445f4ee` on the Marketplace repo: **25 changed paths**, matching the note. Computed the exact intersection between the changed paths and every real file-name token cited in the note (excluding the trivial `.spec.ts` suffix): **exactly the 9 files listed** in the note's bullet list — 6 modified (`direct-send.service.ts`, `assistant.orchestrator.ts`, `assistant.router.ts`, `whatsapp-booking.service.ts`, `service-route-map.json`, `marketplace-flags-root.ts`) and 3 added specs (`wa-conversation-remote.unit.spec.ts`, `whatsapp-booking-remote.unit.spec.ts`, `assistant-remote-retry.unit.spec.ts`), each with its pin stated. The other 5 added files in the diff are not cited by the note, so "Every other cited file is byte-identical" holds. Also verified the post-pin note on PR 701 (`43173168`) moving assistant files to `apps/api/src/assistant/` (CODE-READ on Marketplace main `bc2f8d0a`).

## Spot-checked pins and helper claims (CODE-READ / MEASURED at stated pins)
- `leads/lead-notifier.ts` at `cd87a2e2`: `@Optional()` `direct` param at `:38`, fallback `this.hub.send(...)` branch at `:41` — matches.
- `common/ports/direct-send.service.ts` at `cd87a2e2`: `LOCAL FALLBACK` comment at `:132` and `hub.send` at `:133` — matches; `waConversationRemote` helper at `:34-38` (trims/lowercases, unset/`false` off, `true` on, else throws) — matches; `WA_CONVERSATION_REMOTE` gate inside `isRemote` at `:126` — matches.
- `marketplace-flags-root.ts:78` at `cd87a2e2`: doc comment phrase `never a silent LOCAL fallback` — present and contains no `hub.send` call (F3 resolution accurate).
- PR states read via `gh` earlier: 694 merged `cd87a2e2` (head `62ad2d0c`); lines 2 and 3 marked OPEN (`messaging.ts` slot empty, `admin/messaging/channels` rule absent) and lines 1, 4, 5 PARTIAL are consistent with the cited code; the note explicitly labels tests as CODE-READ (not run) and keeps flags OFF / activation NOT_ACTIVE. Non-blocking: the cited Marketplace pin `cd87a2e2` predates PR 701 (noted accurately by the author); future readers must use the stated pins.

## CI at exact head
`MEASURED exact-head-gate.mjs exit 0: ci-required COMPLETED success on 8e9759cb598ee0c75188c9839387ad0fff21816a.`
