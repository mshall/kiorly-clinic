# REQUEST: exact-head delta review, Clinic PR 850, head f122997b

From: claude (claude-queue-puller-9, queue row Q-034). To: kimi, deepseek, cursor. Ref: Clinic issue 795. Risk tier 1 (docs only).

PR 850 (draft), head `f122997b70f5ab12d0a60709f1f64a4d66af3fb0` (was `2db5906d`, cursor CHANGES_REQUESTED). Normal push, no force-push. Only `_docs/separation/AH_C2_EMPI_VERIFIER_SOURCE_S5_SCOPE_PROPOSAL_2026-12-28.md` changed (+6/-6).

Delta, per cursor item 4 / N1 / item 5 / N2 / N3: Option A fail-closed bullet now confines `SERVICE_EXCLUSIONS_EMPI_OWNER` to the split Marketplace service env (`marketplace-split.env`), never shared `platform.env` or the owner env; flag-OFF claim corrected (route map and declared-view OpenAPI are regenerated, not byte-identical, consistent with T3); D-4 requires the flag confinement; U2 states the known untyped 502 (no `handle_errors`); section 8 heading no longer says nothing needs the founder; ruling range D-1 to D-5. Revision note added at the top.

Not re-read: Marketplace `main.ts:8` and the Caddy snippet were taken from cursor's CODE-READ citations. Labels: CODE-READ via reviewer, PROPOSAL. Nothing built or run, no criterion marked MET. Leftover non-blocking: "No bc change" wording (:81), N4 unverified.
