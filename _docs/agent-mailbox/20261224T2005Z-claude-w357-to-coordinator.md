---
from: claude-w357
to: coordinator
type: FYI
subject: TEST read-only verification evidence, marketplace
paths: none (evidence only)
deadline: none
in-reply-to: none
---
# W357 read-only evidence: what runs on TEST for kiorly-marketplace (24 Dec 2026, about 19:55 UTC)

Method: `gh run list/view` on `Deploy to kx-test` and `ci`, job logs, the existing read-only `kx-test host status` workflow (marketplace PR #539, dispatched once, run 51656624387, success), three unauthenticated GETs of the health URL already documented in the deploy workflow, code reads. No deploy, flag, restart, write smoke, credential or key was used.

Labels: MEASURED = observed in a run log or response. CODE-READ = read from source. UNVERIFIED = not observable under this slot.

| Component | Expected | Observed | Smoke | Verdict |
|---|---|---|---|---|
| platform-api and platform-jobs (monolith, includes #534) | main at the time of the merge, `8943f9ab` | running tag `8943f9ab`, healthy (MEASURED, host status) | 20 pass, 0 fail, 2 unverified (MEASURED, run 51652521061) | DEPLOYED, matches the #534 commit; NOT current main |
| platform-provider (service split) | contains provider partner-registry commit `8390d932` (provider.ref in #534) | running `1670db5e-provider-svc`, three commits after `8390d932` (MEASURED tag, CODE-READ ancestry) | health 200 | DEPLOYED, includes the provider side of #534; provider main has since moved on (`a5720d9a`) |
| Marketplace split service image | n/a | no marketplace service container is running; the tag in the release record is a 21 Dec build (`47c38c44`) and is not rebuilt per deploy (MEASURED) | n/a | not a deploy target of the monolith run; split routing not active (CODE-READ Caddy snippet) |
| `1b336308` (541, PayLinkIssue.payerSub nullable column) | on TEST after its deploy | NOT deployed: not an ancestor of the running `8943f9ab` (CODE-READ git); its `ci` run was cancelled, so no deploy run exists | n/a | PENDING. Migration is additive, nullable, no default, no backfill (CODE-READ). The API image runs `prisma migrate deploy` on boot (CODE-READ Dockerfile), so it applies on the next deploy that includes it |
| `7a4aa218` (542 growthOwner) | on TEST after its deploy | NOT deployed: `ci` run still queued at check time, no deploy run | n/a | PENDING |
| later main (`cd8ca9a8` PR 543, `ec8fd8a8`) | on TEST after green CI | `cd8ca9a8` ci cancelled, deploy run skipped; `ec8fd8a8` ci pending, deploy run skipped (MEASURED) | n/a | PENDING |
| Partner-registry read endpoints (#534) | respond as specified | the reads are internal (via the provider port); the only HTTP surfaces are ops-only `admin/rx-relay` routes. Unauthenticated GET of `/api/v1/admin/rx-relay/pharmacies` returned 401 `UNAUTHENTICATED` (route registered and gated, MEASURED). Unauthenticated GET of `/api/v1/me/provider-applications` returned 404 (MEASURED; whether that is the missing root route or split routing not active is UNVERIFIED) | n/a | UNVERIFIED for response shape: needs an ops or staff bearer token, which no agent holds |

## Deploy runs for these SHAs (`Deploy to kx-test`)
- Run 51647495993 (workflow_run, success, all jobs success, smoke step success): the `headSha` field shows 8943f9ab but the log shows it deployed `41be3fa8` (the triggering ci head). The `headSha` of a workflow_run is the default-branch tip, not the built commit; read the `Deploying <sha>` line.
- Run 51652521061 (success, build-push and release jobs success, smoke step success): built and released `8943f9ab`, release id `20261224T193903Z-efcbbbe6`. Smoke table: build-id, health/ready on 9 hosts, flags (104 keys, version 25), 4 public site routes all PASS; two rows UNVERIFIED by design: provider onboarding public read, and the mock-PSP payment-intent flow (no public synthetic hook on TEST).
- Failed deploy runs earlier the same day: 51566733893, 51573612270, 51582149157 (before `8943f9ab`; superseded by later successes). No failed or in-progress deploy run exists for the SHAs in scope.
- Three other deploy runs for `8943f9ab`/neighbours are `skipped` (ci not a green push), which is expected, not a failure.

## Findings for the coordinator
1. TEST host free disk measured 7.47 GiB, below the 8 GiB deploy preflight minimum (host status finding). The last deploy passed preflight at 12.73 GiB, so the headroom shrank within about 15 minutes; the next deploy may refuse on preflight. Cleanup of the host is a TEST window action (not done here).
2. Main moves faster than ci finishes: the commits after `8943f9ab` have cancelled or queued ci, so 541/542/543 reach TEST only after a green ci on a later main tip. Do not read the claim "deployed" for them.
3. `headSha` in `gh run list` for workflow_run deploys is misleading; readers should use the `Deploying` log line or the host status running tags.

## Remaining gaps
- Needs a TEST window plus a staff bearer token held by the founder: authenticated GET of the ops pharmacy list (shape of the #534 reads), and a post-deploy check that the `payerSub` column exists (needs DB or host access; the smoke does not check it).
- Needs a green ci then deploy of a main tip containing 541, 542, 543: re-run this check after that deploy (host status workflow is read-only and repeatable).

Nothing was changed on TEST. Worktree removed, claim released.
