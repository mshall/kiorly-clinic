# 08 CI/CD and releases

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: How changes are validated, merged and deployed, and what an agent may and may not do.
- Sources (path@last-commit SHA): `_docs/agent-mailbox/README.md`@10580e66; `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md`@64016a41; `_docs/governance/LOCAL_CI_PLATFORM.md`@a1b2d857; `_docs/launch-gates/DEPLOY_PATH_AUDIT.md`@f74f36e5; `_docs/ci-speed/CI_BASELINE_2026-12-22.md`@1ef33e97
- Status: Approved policy. Throughput numbers are in `_docs/ci-speed/` evidence files (MEASURED there); none are claimed here.
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


## Validate
- Run focused tests during iteration, then the repo's full required set locally before pushing (typecheck including tests, unit, integration where relevant, naming and route gates). Local CI first, GitHub Actions is the gate for public repos.
- GitHub Free constraints: no paid or larger runners, no extra organisation, no visibility change for minutes. The GitHub API budget is shared by all agents: no polling loops, one `gh pr checks` per five minutes at most, no `gh run watch` loops.
- Private repos: no GitHub Actions; local CI only with signed evidence (`LOCAL_CI_*` governance files).

## Merge
- Exact-head green only: `gh pr merge <n> --repo mshall/<repo> --squash --match-head-commit <full sha>`. Never red-merge, never skip or weaken a required check.
- Clinic squash titles and docs pushes carry the `[skip ci]` token (it skips CI, it is not a deploy ban); marketplace titles must not.
- A docs-only fast-forward push to `main` after fetch and rebase is allowed for docs.
- Squash merges make stacked branches stale: re-merge `origin/main`, regenerate generated files, then run the final CI.
- Rerun a failed PR job ONCE for a Docker pull-rate-limit failure; never rerun or cancel main push runs.
- Clinic PR retry (D7 correction, Q-458; measured 28 Dec 2026): rerun the same failed run with `gh run rerun <run-id> --failed` (same run, attempt 2, only failed jobs and dependants); do NOT close and reopen the PR, push an empty commit or dispatch a new run to retry. Evidence `_docs/platform/Q458_CLINIC_RETRY_TRIGGERS_2026-12-28.md`; guidance `_docs/runbooks/CI_RETRY_GUIDANCE_2026-12-28.md`.

## Deploy (policy section 13)
Implement, validate, merge, publish shared versions, TEST deploy, TEST verify, LIVE deploy, enable by default, LIVE health, monitor, roll back if needed. Report four separate statuses with evidence each.
- LIVE only through the governed deploy path (Clinic: manual `Deploy to AWS` workflow behind the launch guard). The coordinator grants shared TEST and LIVE windows one at a time. Never edit the guard.
- The live pilot Clinic carries real data: code deploys only with additive migrations, a verified restore point, the same SHA green on TEST, smoke after, and a rollback that needs no data rewrite. Backfills, rewrites, deletes and destructive migrations are founder-gated.
- Immutable public registry publishes count as irreversible and stay gated. Private artifacts, vendored tarballs, container images and internal packages are routine.
- Mobile: distinguish build, TEST distribution, production build, store submission, store approval and user availability; store submission needs the founder.

## Measure
When you change CI usage, measure queue wait, P50 and P95 duration, runs per merged change, retry rate and merge throughput before and after; label estimates.
