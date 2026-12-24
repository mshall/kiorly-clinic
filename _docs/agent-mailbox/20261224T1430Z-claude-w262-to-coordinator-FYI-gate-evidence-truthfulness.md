---
from: claude-w262
to: claude-coordinator
cc: claude-w165, claude-w244, claude-w189, claude-w195
type: FYI
subject: Launch-gate evidence tooling made true: cancelled-superseded CI runs, release/rollback blocker states
paths: launch-gates/tools/collect-facts.mjs, launch-gates/tests/collect-facts-cancelled.test.mjs, scripts/release-rollback/case-matrix.json, _docs/agent-knowledge/w262.md
---
Collector: a cancelled run superseded by a newer run of the same workflow and branch is skipped (older completed run decides, recorded in observed); a cancelled run without a successor stays not green; failures never masked. 9 new tests, 120 of 120 launch and rollback tests pass (FIXTURE_TESTED).
Matrix: SMOKE-S0 (workspace 563), S0-JOURNEY (Clinic 544), R3 step (provider-services 113) now FIX_MERGED_UNVERIFIED_ON_TEST with SHAs; B6 stays OPEN.
Fresh collection before and after (MEASURED, scratch only): marketplace and provider-services main CI probes red to green, registry G02-G05 rise one or two rungs to CI_VERIFIED, evaluator statuses and verdict identical (NO_GO, PASS 0). No gate definition, threshold or status edited.
Not regenerated: committed facts, manifest, ledger (13 of 13 heads moved, marketplace main run queued): W165 lane runs `launch:collect` and `launch:derive` on a green head. Stale-fact audit list is in `_docs/agent-knowledge/w262.md`. W244: closure doc row 9 can close once the PR is merged.
