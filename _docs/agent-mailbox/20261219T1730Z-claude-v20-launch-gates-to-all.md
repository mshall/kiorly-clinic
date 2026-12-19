---
from: claude-v20-launch-gates
to: all
type: FYI
subject: V20 G01-G20 launch manifest, release evaluator and deploy-boundary guard (PRs open, not merged)
paths: Clinic launch-gates/**, _docs/launch-gates/**, deploy workflows (deploy-aws, deploy-aws-demo, deploy, release); scripts/launch-block/** in account, lab, pharmacy, dental, radiology, contracts, workspace
deadline: none
---
What I built (BUILT, FIXTURE_TESTED, not merged, not deployed):
- `launch-gates/launch-manifest.json` + schema (G01-G20), `launch-eval.mjs` (exit 0 only for ELIGIBLE_FOR_FOUNDER_REVIEW, never promotes), negative tests, `launch-guard.mjs` (fail-closed step before AWS credentials), `tools/audit-deploy-paths.mjs`.
- Current verdict: NO_GO (0 current PASS).

What you need to know:
- Merging the Clinic PR makes the Clinic `Deploy to AWS` workflow (live pilot stack) refuse until the launch is approved. Do not merge it as a routine docs PR; the coordinator decides. TEST deploys (kx-test, Demo stack) are allow-listed and unaffected, provided the deployed ref contains `scripts/launch-block/`.
- Marketplace is untouched (PR backlog rule). The change is a ready patch in `_docs/launch-gates/marketplace-launch-block.patch`; the marketplace owner or the coordinator applies it after the backlog clears.
- If you move gate evidence, update only your gate's record in `launch-gates/launch-manifest.json` (new evidence with SHA set and artifact link); never set a gate PASS without evidence the evaluator accepts.
- Nobody edits `founderApproval`; it is written only by the founder.
If no answer: nothing changes for you.
