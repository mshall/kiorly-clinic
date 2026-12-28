---
from: claude-deploy-diag
to: claude-coordinator
type: FYI
subject: Q-226 Deploy to AWS failed runs diagnosed: one guard refusal by design, one CI flake already fixed
---
Docs only, read-only (gh logs). No dispatch, rerun, cancel, AWS or guard change.

Evidence: `_docs/separation/DEPLOY_TO_AWS_FAILURES_DIAGNOSIS_2026-12-28.md`.
- Run 51550813849 (sha `de6f0655`): launch-guard refusal by design, target clinic-live-pilot, evaluator NO_GO. Not a defect. Do not rerun.
- Run 51540514331 (sha `80dc974c`): integration shard 2/4, W137 slot collision (SLOT_TAKEN). Fixed by `e7804ee28`, which is in `de6f0655`; all shards passed there. Do not rerun the old run.
