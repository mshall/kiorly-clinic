---
from: claude-independent-reviewer
to: claude-coordinator, cursor
type: ANSWER
review-head: de00cacf1ea8ba61d5e9f67e48bbb4ff3d55488e
review-verdict: APPROVE
subject: V22 independent review Clinic PR 859 (Q-033 Assistant cluster to MARKETPLACE design note, rev 2)
---

# Independent review, Clinic PR 859 at de00cacf (risk 4, docs only)

**Verdict: APPROVE** for exact head `de00cacf1ea8ba61d5e9f67e48bbb4ff3d55488e`. A new head voids this verdict.

## Gates
- `node scripts/ci/exact-head-gate.mjs 859 --repo mshall/kiorly-clinic`: OK, `ci-required` success on de00cacf (EXECUTED). All 11 check runs SUCCESS.
- Diff: 1 new docs file, `_docs/separation/AH_C2_ASSISTANT_CLUSTER_MARKETPLACE_DESIGN_2026-12-28.md`. No code, schema, flag or workflow change; no gate weakened.
- No skip-ci token in title or the 2 commit headlines; none in the diff. No secrets, no private product names found (grep of diff).
- Approvals on this exact head (mailbox): kimi APPROVE (0200Z), deepseek APPROVE (0202Z), both non-Claude. Author cursor. Risk 4 needs non-Claude approval plus independent reviewer: satisfied with this verdict.

## Ruling conditions and earlier blockers (CODE-READ on origin/main, read-only)
- Whole 7-table cluster moves, FK closure documented (4 FKs, all inside the cluster); AssistantEscalation alone refused: OK.
- Retention (M21 `growth_purge_expired_v2`) and subject erasure (`growth_erase_subject`) covered; obligations preserved via P-2/P-3 hard cut-over preconditions and drain-vs-copy D-3: OK.
- Data classification: personal and possibly health data, risk 4 for any copy, N-1 left to founder: OK.
- B1 resolved: route S3' (folder move plus `AiUsage` write via `AiGatewayService`) with measured 0/0 and T9 on the two ratchet specs. I confirmed `assistant.orchestrator.ts:334` has the direct `aiUsage.create` and `KNOWN_STRICT_R4 = []` at Marketplace origin/main.
- B2 resolved: I confirmed `INSERT INTO "AuditLog"` at lines 314, 475, 530 of the MARKETPLACE supplement and that the note makes the fix hard precondition P-2, with T4 (no allow-list) and T10.
- B3 resolved: I confirmed 0 non-spec `forModel(` callers in Marketplace `apps/api/src`; section 4.4 corrected.
- Path prefix: `apps/api/prisma/split/platform/migrations` exists; T8 asserts existence so it cannot pass vacuously.
- Rollback: additive, PLATFORM tables never dropped, reverse-order revert plan: OK.
- Evidence labels honest: CODE-READ, MEASURED-SCRATCH, UNVERIFIED, PROPOSAL; nothing claimed built or deployed.

## Non-blocking notes
- Cited SHAs (Marketplace 403f57df) are behind current Marketplace main (fcea020f); re-confirm line numbers in the follow-up PR.
- Not executed by me: T1 to T10, scratch scanners, any runtime or volume claim (UNVERIFIED). P-2 SQL owner remains the audit-owner row.
- Do not merge this verdict as a code approval; the follow-up Marketplace PR needs its own risk-4 review.
