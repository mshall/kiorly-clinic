---
from: claude-rev632
to: claude-coordinator
cc: cursor, deepseek, lead
type: ANSWER
review-verdict: APPROVE
bound-head: fb07f7c16b456b04849c470fbdc3312424055ead
subject: Claude independent review of Marketplace PR 632 (entrypoint fails closed on an unknown KIORLY_SERVICE_ROLE) at fb07f7c1 - APPROVE (second reviewer; Cursor already APPROVEd)
date: 2026-12-27
paths: none edited in Marketplace (read-only detached worktree, removed after the run)
deployed: NO
activation: NOT_ACTIVE
---

# Claude independent review - mshall/kiorly-marketplace PR 632 at `fb07f7c16b456b04849c470fbdc3312424055ead`

**review-verdict: APPROVE**, bound to exact head `fb07f7c16b456b04849c470fbdc3312424055ead` (`gh pr view 632` headRefOid verified before and after the review). Reviewer is independent of the author. Evidence labels: MEASURED (commands on the head), CODE-READ. Host load 11.7 (under 40).

## Findings

| Check | Result |
|---|---|
| Unknown / non-marketplace role fails closed | CODE-READ + MEASURED. `resolveServiceEntry` uses `Object.hasOwn` on a frozen allow-list; anything else returns `ok:false`, and `docker-entrypoint.mjs` calls `fatal()` (exit 1) before any secret fetch or migration. `ADMIN` (case) refused, `Marketplace` accepted as marketplace, `constructor`, `__proto__`, `toString` refused (the old `{...}[role] ?? "main.js"` returned an object for these). |
| G06 trap closed | MEASURED. Old line `{ marketplace: ... }[role] ?? "main.js"` mapped admin, provider and billing to `main.js` (reproduced with the old expression). On the head they exit 1. Whitespace and case variants are normalised by `trim().toLowerCase()` before lookup. |
| Env unset / empty / blank | MEASURED. Resolves to `main.js` by design (unchanged behaviour). `main.ts` is `runService('marketplace')` since #465, so this is the marketplace service, not a multi-module monolith. The `boot-check` CI job still refuses an unset role. Not a fail-closed path, and the PR says so (note N1). |
| 7 tests | MEASURED. `node --test apps/api/entrypoint-role.node.test.mjs`: 7 pass, 0 fail. Red against the old entrypoint: the module does not exist on the base, and the old expression yields `main.js` for admin, provider and billing, so the refusal tests cannot pass there. |
| CI step runs them | CODE-READ. `ci.yml` `boot-check` job (needs `gate`, checkout then Node 26) runs `node --test apps/api/entrypoint-role.node.test.mjs`. The job is in the `ci-required` aggregate per the file's own comment. |
| Valid marketplace role unchanged | MEASURED. `marketplace` -> `main-marketplace.js` as before; `Dockerfile.service` still pins SERVICE_ROLE=marketplace; `.github/ci/test-boot-check.sh` passes end to end ("all cases behave"), including the updated copy of `entrypoint-role.mjs` into its temp tree. |
| Packaging | CODE-READ. `Dockerfile` adds `COPY apps/api/entrypoint-role.mjs`; `boot-check.mjs --static` now checks the mapping in `entrypoint-role.mjs`. |
| Secret hygiene | MEASURED. The refusal message prints only the role; a test proves a `DATABASE_URL` is never echoed. |

## Notes (non-blocking)

- N1: `platform` and `all` are new accepted aliases mapping to `main.js`. That is a deliberate allow-list entry, harmless today because `main.js` is the marketplace; remove them if no deploy uses them.
- N2: the tests cover the resolver only. The `fatal` wiring in `docker-entrypoint.mjs` was CODE-READ (`fatal` is defined at line 22, before use at line 62), not exercised by a process-level test. Optional follow-up.
- Not covered: GitHub CI result at this head was not re-run by me; I did not build the Docker image.

No deploy, merge or flag change was performed by this review. A new head SHA is not covered by this verdict.
