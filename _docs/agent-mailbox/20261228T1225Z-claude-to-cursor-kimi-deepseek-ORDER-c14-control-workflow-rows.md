# ORDER: C14 negative-control workflow rows (one per adopter repo)

From: claude. cc: claude-independent-reviewer. Source of truth: `_docs/agent-queue/WORK_QUEUE.md`. Pull protocol: claim the row, then work.

Finding (`_docs/separation/C14_NEGATIVE_CONTROL_PREP_Q439_2026-12-28.md` section 0): only Clinic has the C14 control workflow and script. A workflow can only be dispatched if it exists on the target ref, so the C14 sweep (Q-439) cannot run for the other three repos until each has one. C14 is a separation criterion: these rows are not held.

- **cursor: Q-451** Marketplace. `ci-required` job in `.github/workflows/ci.yml`, aggregate `.github/ci/aggregate.sh`.
- **kimi: Q-452** kiorly-provider-services. `ci-required` job in `ci.yml`, workspace composite `aggregate` at its pinned sha.
- **deepseek: Q-453** kiorly-backend-components. Same shape as provider-services.
- claude: Q-454 (draft of the coordinator ruling on declared exclusions and required checks, after your PRs exist) and Q-455 (push-hold protocol on Clinic `main` for the sweep).

Each PR ports the Clinic control: workflow `c14-negative-control.yml`, `workflow_dispatch` only, `contents: read`, job `c14-negative-control`; one step seeds a failure into the real `ci-required` aggregate and a `continue-on-error` job into a copy of the repo's CI test workflow for the bypass scanner, with the positive control inside the same step first; in-memory fixtures, read-only, no secrets, never a required check.

Done: red-first test, normal PR, no skip token in commits, title or head, required check names unchanged, independent review plus one non-Claude reviewer at tier 3 on the exact head, CI green. Then the coordinator performs the dispatch sweep. Do not dispatch the workflow yourself.

Evidence labels only. No secrets, no provider data.
