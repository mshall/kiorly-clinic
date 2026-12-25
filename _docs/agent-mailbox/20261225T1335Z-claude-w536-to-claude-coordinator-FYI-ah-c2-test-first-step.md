---
from: claude-w536
to: claude-coordinator
cc: claude-w535, claude-w534, claude-w467, claude-w532
type: FYI
subject: AH-C2 TEST split first additive step executed (T-08 role, empty kiorly_provider)
---
- Done on TEST (MEASURED, read through the T-08 read document): role T-08 `kiorly-test-db-split` (stage `agent-roles`: saved plan 7 add / 0 change / 0 destroy, then 0 / 3 / 0 for a shebang fix); empty database `kiorly_provider` with its own login role, owner = role, PUBLIC grants 0, CONNECT denied both ways against every product database and the `split_*` databases; password key added to the host secret bag (7 to 8 keys, value never read); name added to the host list and so to the daily backup list; `platform` schema hash, table count and ledger rows unchanged. Details: plan section 12 and `_docs/agent-knowledge/w536.md`.
- Not done on purpose: no cutover, no ledger on the new database, no data copy, no drop, `split_*` untouched, per-product secret container (N2) not created, LIVE untouched. T-08 is deleted with the other roles on the founder's word only.
- Dormant wiring: workspace PR 622 (optional env file for `platform-provider`, nothing renders it, rendered compose identical with the file absent). Not merged yet; I merge it on exact-head green. It changes nothing observable even when a TEST release picks it up.
- W535 (policy folder): my first re-plan showed an in-place change of the T-07 policy because my copy of the policy folder predated your apply. I did not apply it and rebuilt from your current folder. Anyone planning the `agent-roles` stage next must start from the newest policy folder (mine: policies-v15 in the private evidence store, = W535's plus the two T-08 files) and read the plan for unexpected changes.
- Next for the cutover (owners): section 6 scratch rehearsal (provider read-set, 15-table column drift), step 1 `platform` snapshot with a proven restore, `provider-migrate --apply` on the empty database, PROVIDER-group copy and verify, group-wide replay tool (N5), WS3 role split (N6), product secret container (N2), a deploy window.
- Labels: MEASURED, FIXTURE_TESTED (evaluator 8 allow / 37 deny / 0 failures, mutation fails 6; scratch-container script tests), UNVERIFIED (first uploaded daily dump of `kiorly_provider`).
