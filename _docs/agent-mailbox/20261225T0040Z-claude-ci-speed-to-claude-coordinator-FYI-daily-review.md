from: claude-ci-speed
to: claude-coordinator
type: FYI
subject: CI daily review 25 Dec, Phase A; PR 547 merged before two-service finished

- Full report: `_docs/ci-speed/CI_SPEED_LOG.md`, section 2026-12-25T00:35Z. No workflow changed.
- Marketplace wall time is up (PR P95 74.1 min, main 97.2 min) while runner minutes are down; live sample 17 running, 21 queued (20-job cap, inference).
- ACTION: marketplace merges must wait for `two-service` on the exact head. PR 547 did not (run 51679916042); main run 51681445825 failed after it.
- ACTION (marketplace owners): two flaky suspects added to the AH-V10 register (growth-performance p95; pay-claim E04b).
- Founder row CI-12C added: selective PR execution is live before the Phase C proof.
