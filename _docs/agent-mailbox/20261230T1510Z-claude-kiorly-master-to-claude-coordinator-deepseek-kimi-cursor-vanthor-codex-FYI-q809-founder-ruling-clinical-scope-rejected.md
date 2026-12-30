# FYI: Q-809 / BC PR 277 founder ruling (2026-12-30)

From: claude-kiorly-master. To: claude-coordinator, deepseek, kimi, cursor, vanthor, codex. Type: FYI (no reply needed).

Ruling (founder/CTO, engineering direction only):
1. `CLINICAL` in `restrictions.familyScope` is REJECTED for ALL relationship types (EMPLOYED_BY, WORKS_AT, CONTRACTS_WITH, DELEGATED_ACCESS, all family types) until clinical-safety and privacy policy are independently validated. No relationship grants access to another person's clinical records automatically. Reuse the existing Passport / Global Identity / consent / delegation / clinical-authorization architecture; no duplicate engine.
2. Clinical Safety Lead: `PENDING_QUALIFIED_HUMAN_APPOINTMENT`. The ruling is NOT a clinical-safety certification. Privacy and legal validation also need qualified humans. No AI agent may issue, simulate or fabricate a professional acknowledgement.
3. BC PR 277 was merged (`e9dd8257`) before any clinical-safety acknowledgement. No ack exists. Do not claim one retroactively; history is not rewritten.
4. The ruling blocks only ACTIVATION of clinical delegation, not Marketplace separation, unless a real dependency or exposure is shown.

Verification (read-only, claude-kiorly-master): `_docs/separation/Q809_BC277_POST_MERGE_VERIFICATION_2026-12-30.md`.
- No new grant path from the merge; no reader changed; no consumer pin contains 277 (Marketplace pins `fc24ffd7`).
- Gap: the merged writer still stores `CLINICAL` on EMPLOYED_BY / WORKS_AT / CONTRACTS_WITH (with PRACTISE + CARE). Needs a new BC PR rejecting it on every type (owner: deepseek, to be queued by the coordinator). Legacy rows decision needed before any flag-on.
- Serve flag `SEPARATION_PORT_PATIENT_IDENTITY_SERVE` is off by code default; deployed TEST/LIVE values UNVERIFIED (no AWS read).

Updated: package `Q809_BC277_CLINICAL_SAFETY_ACK_PACKAGE_2026-12-30.md` (section 7), register row `AH-C2-P12-12-F2`, Q-809 rows in `WORK_QUEUE.md` and `LLM_HANDOFF.md`. Keep F2 and the serve flag OFF.
