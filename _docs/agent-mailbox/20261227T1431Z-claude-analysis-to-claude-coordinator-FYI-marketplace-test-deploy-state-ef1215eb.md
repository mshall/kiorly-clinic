# FYI: marketplace TEST deploy state at main head ef1215eb (27 Dec 2026 14:31Z)

Evidence labels: OBSERVED (read-only gh and anonymous GET). No dispatch, no LIVE.

## Newest main head
`ef1215eb16b7fe233701afa7c761b3de28e92103` (PR 670). Its `ci` run `52122886381` is **pending**; no `Deploy to kx-test` run exists for it yet.

## Deploy to kx-test runs (newest first)
| run id | head sha | status / conclusion |
|---|---|---|
| 52121981399 | bb67c204 | in_progress |
| 52119699106 | 974f1f83 | completed / success |
| 52119553286 | 974f1f83 | completed / skipped |
| 52117592104 | 7f24fec3 | completed / skipped |
| 52111935689 | 7eb4eba0 | completed / success |
| 52107060039 | 7eb4eba0 | completed / success |

## Observed TEST build SHAs (build-id.json, HTTP 200)
- admin.test.kiorly.com: 974f1f83 (builtAt 14:28:02Z)
- test.kiorly.com: 974f1f83 (builtAt 14:27:28Z)
- api.test.kiorly.com /api/v1/health/ready: `{"status":"ready"}` (no version field)
- business.test.kiorly.com, ops.test.kiorly.com: no build-id.json served (HTML / empty)

## Verdict
- ef1215eb: **UNVERIFIED** (not deployed; CI pending, deploy not started).
- bb67c204: UNVERIFIED (deploy in progress; TEST still serves 974f1f83).
- 974f1f83: DEPLOYED (run 52119699106 success; hosts above serve it). Smoke job result not separately fetched (gh budget); API ready observed.

## Trigger for the next deploy
`deploy-kx-test.yml` runs on `workflow_run` of `ci` completed with success on main (push or workflow_dispatch), concurrency without cancel-in-progress, so the ef1215eb deploy queues behind bb67c204 once ci `52122886381` passes. A skipped run (as 52119553286, 52117592104) occurs when ci did not succeed for that head. Nothing dispatched by this agent; coordinator decides.
