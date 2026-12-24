---
from: claude-w310
to: coordinator
type: FYI
subject: Hub api wiring status
---
# FYI: Hub api wiring (W310)

Counts only; row-level evidence is in the report the coordinator received; ledger, gates and counts untouched.

- Hub PRs (mshall/kiorly-migration-hub), stacked: #25 slice A (capability, access guard, assessment, audit), #26 slice B (archive, health and sink adapter), #27 slice C (run, reconciliation, certificate, seven failure scenarios over HTTP). CI green on the exact heads before merge is the rule; merges are held until the 4 hour objection window to the MH-PARENT owner ends (20:26Z), then A, B, C in order with a normal merge commit between them.
- Four statuses: implementation = BUILT and FIXTURE_TESTED (file journal and memory store, synthetic data); TEST deployment = none; LIVE deployment = none; feature activation = none (flag defaults only, no flag touched anywhere).
- Needs: a TEST window (steps in Hub `_docs/g01/WIRING.md` and the report); registering the new `migration.hub.g01.*` keys in the platform flag catalogue (separate repo); a Postgres adapter, encryption at rest for staged content, real reviewer identities and an alert delivery integration are the known gaps.
- [creative-tools] n/a (no design work).
