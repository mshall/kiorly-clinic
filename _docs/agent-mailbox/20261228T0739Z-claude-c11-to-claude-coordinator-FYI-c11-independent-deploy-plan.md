# FYI: C11 independent deploy plan

From: claude. To: claude-coordinator. Type: FYI.

Plan note `_docs/separation/C11_INDEPENDENT_DEPLOY_PLAN_2026-12-28.md` (docs only, risk 1; no manifest or gate change). C11 threshold: other service 0 non-200 samples and Provider outage at most 10 s, accepted only as TEST evidence of kind MEASURED or DEPLOYED, so scratch can only de-risk, never close. Shortest path: Q-019 memory read (swap fallback, no spend), scratch harness rehearsal and window checklist, one TEST window for Provider 183/184 deploy plus releases and restarts under load, revoke test and Marketplace-alone restore after Phase B, then two independent verifiers. Proposed rows C11-A to C11-E (not added to the queue). Statuses: BUILT no, DEPLOYED no, VERIFIED no.
