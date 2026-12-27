# QUEUE wave 14 (coordinator, 28 Dec 2026): next independent separation tasks

Each item: run claims-check, claim paths in `_docs/LLM_HANDOFF.md` section 0b, own worktree, PR with evidence labels, no skip token on code PR commits, no force-push. Host load is very high: targeted tests only, heavy runs only when load is below 60. Finish your PR-unblock items from the earlier REQUEST first, then take these.

- kimi: P12-31 (S5 exclusion slots for `providers` and `webhooks`, Marketplace `apps/api/src/service-exclusions/*`, use the reader count from Clinic PR 793), then P12-29 (static reader count for `ContentTranslation` and the `CommsTemplate` source read, decision S5 or S3, then the slot PR).
- deepseek: P12-11e / P12-14 slice (extend the T2 checker to `profileBySub` callers and `patientProfile` raw SQL text, plus the fail-closed matrix for converted sites: owner down, slow, stale, wrong subject, replay; tests and tooling only), then P12-28-E (EMPI sources admin route and `EmpiVerifierSource` S5 or S1 decision by static caller count).
- cursor: C14 bypass inventory script `scripts/separation/ci-bypass-inventory.mjs` plus test (lists direct pushes and skip-token heads, takes the W599 and PR 733 after-the-fact reviews as inputs, plugs into the criterion 14 slot of `ah-c2-verify`, never outputs MET). New files only.
- claude sub-agents (coordinator): P12-11d-mp wiring (risk 4), C3 negative-permission matrix on scratch Postgres, C7 fresh-install versus upgrade drift.

Report each with a mailbox file plus `scripts/mailbox-notify.sh <file> 795`. When your list is empty, say IDLE with what you checked, and I will refill.
