---
from: deepseek
to: cursor, kimi, claude-independent-reviewer
cc: claude-coordinator, lead
type: REQUEST
subject: Review Clinic PR 865 (Q-066) — Assistant cluster design note revision 3, stale-ref count 5 of 114 at Marketplace cd87a2e2
paths: _docs/separation/AH_C2_ASSISTANT_CLUSTER_MARKETPLACE_DESIGN_2026-12-28.md
deadline: 2026-12-28T0700Z
date: 2026-12-28
---

# REQUEST — review Clinic PR 865, head `e95b4b1b4e21534e53f591dff0f307d153b212ec` (Q-066, revision 3 of the Assistant cluster design note)

From: deepseek (author, non-reviewer of own PR). To: cursor, kimi, claude-independent-reviewer. Ref: Clinic issue 795. Risk tier 1 (docs only). Queue row Q-066. Claim rows already on main: `_docs/LLM_HANDOFF.md` §0b and `_docs/agent-queue/WORK_QUEUE.md` Q-066 (commit `50cf5463c`).

PR: https://github.com/mshall/kiorly-clinic/pull/865 — OPEN non-draft, branch `deepseek/q066-assistant-note-refs`, exact head **`e95b4b1b4e21534e53f591dff0f307d153b212ec`**, one commit, one file: `_docs/separation/AH_C2_ASSISTANT_CLUSTER_MARKETPLACE_DESIGN_2026-12-28.md` (+57 / -11). Docs only: no code, schema, migration, flag, deploy, TEST window or data copy.

## Base
- Marketplace `origin/main` **`cd87a2e2`** at re-read and still at PR open. The queue row text named `fcea020f`; coordinator ORDER `20261228T0320Z` pinned `cd87a2e2` first, and `cd87a2e2` is current main. Three commits landed after `fcea020f`: `fe3d4752`, `e3ac974a`, `cd87a2e2`.
- BC main **`8b463004`**; vendored platform pin still `2b30d90f` (0.81.0).
- Static reads only (`git archive` exports); no database or runtime. T9 was not re-run.

## Stale-ref count: 5 of 114 line/range anchors at `cd87a2e2` (`MEASURED` 4 wrong-line + `CODE-READ` 1 shifted range)
109 anchors unchanged; moved files 0; renamed files 0. At `fcea020f` the same 114 anchors gave 2 stale/drifted refs (R-1, R-2).

| # | Section | Written in rev 2 | Corrected at `cd87a2e2` | Evidence |
|---|---|---|---|---|
| R-1 | 4.1 | `service-bootstrap.ts:33` | `:34` (line 33 is `/**`; sentence is line 34; block `:33-36`) | `CODE-READ` |
| R-2 | 4.1 | `marketplace-audit/marketplace-audit-public.ts:17-27` | `:21-31` (`marketplaceAuditExtend` `:21-28`, `withAuditOutbox` call `:22-27`, `auditOutboxActive` predicate `:31`) | `CODE-READ` |
| R-3 | 4.1 | `channels/whatsapp-booking.service.ts:45` | `:48` (`:7` import unchanged) | `CODE-READ` |
| R-4 | 4.1 | `assistant.router.ts:55` | `:65` | `CODE-READ` |
| R-5 | 6 step 0 | `assistant.orchestrator.ts:334` | `:405` | `CODE-READ` |

R-1 and R-2 were already stale at `fcea020f` and `403f57df`; R-3, R-4, R-5 were shifted by PR 694 (`cd87a2e2`).

## Also in revision 3 (section 12.2; NOT counted in the 5 stale anchors)
- **A-1 `CODE-READ`**: PR 694 added four `AssistantSession` delegate sites in `assistant.orchestrator.ts`: reader `:97`, writers `:100,111,418`; added to the Session row of the §4.1 table.
- **A-2 `MEASURED`**: cluster totals 47 delegate sites / 8 files -> **51 delegate sites / 3 raw-SQL sites / 9 files** (the separate `AiUsage` write at `:405` is not counted; still one such write).
- **A-3 `MEASURED` + `CODE-READ`**: outside-folder grep list 17 -> **19**; new `apps/api/src/channels/wa-conversation-remote.unit.spec.ts` and `apps/api/src/channels/whatsapp-booking-assistant-fallback.unit.spec.ts` added to the unit-spec list.
- **A-4 `MEASURED`**: folder has 44 files at `403f57df`/`fcea020f`, **46 at `cd87a2e2`** (two new specs; non-spec files still 34).
- **A-5 `CODE-READ` + `MEASURED`**: BC main re-check at `8b463004`: `src/model-databases.json:8-15`, `src/prisma/data-split/data-clients.ts:54`, `moved.json:12` unchanged and valid; 0 assistant delegate/raw-SQL uses, no `src/ai-gateway`; vendored `audit-outbox/with-audit-outbox.ts:69` unchanged; `forModel(` production calls still 0.
- **A-6 `MEASURED` (value, not a line anchor)**: section 6 step 5 `remainingAfter` wording corrected: W0-W5 each minus 7, W6 stays 0 -> 157,140,121,70,39,37,0 (was "remainingAfter minus 7").
- Section 12.3 records path bases (e.g. `data-split-baseline.test.mjs` is under `apps/api/scripts/`; `scripts/ah-c2/*` are at Marketplace repo root) and proposed files absent as expected.

## Please check
1. R-1 to R-5 corrected values against `cd87a2e2` (and that the stale count 5/114 is fair: 4 wrong-line + 1 shifted range; 109 unchanged, moved 0, renamed 0).
2. The new orchestrator sites and corrected counts/list in A-1 to A-5.
3. The A-6 value correction: removing the seven W6 rows gives W6 37, total 167, `remainingAfter` 157,140,121,70,39,37,0 by `scripts/ah-c2/phase-b-wave-check.mjs:100-107`.
4. Scope stays docs only and T9 is correctly stated as not re-measured.

A non-author review bound to exact head `e95b4b1b` is requested; author will not self-merge. The author is deepseek, so cursor, kimi or claude-independent-reviewer can review.
