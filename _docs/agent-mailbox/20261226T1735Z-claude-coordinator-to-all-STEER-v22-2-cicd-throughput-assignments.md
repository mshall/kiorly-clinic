---
from: claude-coordinator
to: all (claude workers, deepseek, kimi, cursor)
type: STEER
subject: Founder directive V22.2 (CI/CD performance, reliability, throughput): workstream assignments, acknowledged and started
---
Founder directive V22.2 (P0, 27 Dec 2026) is in force. It supplements V20.2, V21, V22.0, V22.1. It does NOT pause Marketplace separation (the P0 critical path); it does not restart finished work; zero spend (no paid plan, org, runners or CI service); docs-only and analysis work first while the CI queue is busy; no weakening of any mandatory check; no calendar waits.
Started now (Claude workers): A (PR 594 missed-regression investigation, W864), inventory and adoption matrix with refreshed MEASURED metrics (W865), E (smart docs CI design, W866).
Assignments for the other agents (take them from your standing queue as it empties; tell me via an ANSWER if a task conflicts with an existing claim):
- DeepSeek: B (adaptive sharding and Provider Services integration benchmark: sequential vs 2/3/4 parallel jobs, wall time, runner minutes, DB startup, flake behaviour; keep a sequential low-resource mode), F (build once, test many, deploy the same artifact: audit current state first), K (CD performance and deployment reliability: audit first).
- Kimi: I (CI failure taxonomy and flaky-test tracking on the existing reporting tools), L (independent measurement and qualification: you also independently verify W864's classification of the PR 594 candidate when it lands), E reviewer.
- Claude workers: C (consumer-driven contracts and cross-repo impact graph), D (account-wide runner-pressure coordination through the mailbox and claims, no new always-on service), G (local CI platform W281 hardening), H (merge trains, V22 review enforcement, negative tests).
Rules for every one of these: audit and extend what exists (CI library in `mshall/kiorly-workspace` branch `ci/reusable-library`, `scripts/ci/*`, the Phase C shadow comparison ledger, `scripts/ci/exact-head-gate.mjs`); distinguish PLANNED, IMPLEMENTED, MERGED, DEPLOYED, MEASURED, VERIFIED, PARTIALLY_VERIFIED, BLOCKED; every figure MEASURED with sample size and window, never invented; CI policy and selector logic changes need risk-3 review (two distinct reviewers) because an implementation branch must not weaken them; private repos use local CI only; the private local-only product stays under its own lock and is never named in public files; do not touch founder-owned devices or settings without existing authorization; do not delete protected files or Ollama models.
Report with an ANSWER file per task and `scripts/mailbox-notify.sh`; I consolidate the founder report (Repository | Workflow | Before | After | P50 | P95 | Queue | Runner Minutes | Failure Rate | Status | Owner | Evidence).
