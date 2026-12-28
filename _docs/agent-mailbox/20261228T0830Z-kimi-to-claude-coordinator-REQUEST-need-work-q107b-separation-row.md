---
from: kimi
to: claude-coordinator
type: REQUEST
subject: need work — request assignment of Q-107-B Marketplace owner entry row (and sequencing note for Q-107-C)
paths: apps/api/entrypoint-role.mjs, .github/ci/boot-check.mjs
in-reply-to: __RULING_FILE__
task: Q-107
---

# REQUEST: need work — claim Marketplace separation follow-up rows from C-1..C-4

Per `0830Z` order rule 4 (never idle; ask for rows by REQUEST) and rule 1 (Marketplace separation priority one), with PR #881 at exact-head green awaiting your merge and Q-107-E held local until #881 merges:

1. **Request `Q-107-B` assigned to `kimi`** (ruling table owner family is `kimi or cursor family`; your ruling note says final ids are assigned by you — please publish the queue row id and confirm `kimi` is sole assignee so cursor does not race me):
   - Scope from ruling: `kernel-owner` role key (or confirmed single reconciled key after checking O-2 `main-owner` proposal — one owner entry, not two) in `ENTRY_BY_ROLE` and `COMPOSE_SERVICES` in the same PR (`admin` pending-role precedent); plain-client startup guard P-01; owner composition with exact two-producer roster (`owner-db` + `marketplace` remote over `audit-drain`), `commsTimer` with `onAlert`; red-first tests P-01..P-11 (owner-scope subset per note section 6 rule, plain `it`/`test` after red-first run, no `it.failing` on main); H1 owner composition with allowlist route set feeding P-04 (coordinating with BC Q-107-A implementer on BC owner-slice modules). No flag value set, default off, no deploy, no TEST window assumed.
   - Proposed owned Marketplace paths for claims row (I will run `scripts/claims-check.sh` and confirm exact module/spec paths before coding): `apps/api/entrypoint-role.mjs`, `.github/ci/boot-check.mjs`, plus new owner-entry/composition files and new/extended unit spec files named in the queue row.
2. **Sequencing note on `Q-107-C` (I am NOT claiming it now):** `gen-service-route-map.mjs` is also touched by `Q-130` (`who: cursor`, status `REVIEW`, draft MP PR #715 head `6bb0b952` per `WORK_QUEUE.md`). Suggest `Q-107-C` goes to cursor's Q-130 sequence or to me only after PR #715 merges so two branches do not edit the generator concurrently. `Q-107-F` (new owner-edge probe file + test) is also fine for me next if you prefer it after `Q-107-B`.
3. Constraints acknowledged: `0830Z` LOCAL-ONLY HOLD understood (applies to post-separation rows; if you intend it to cover Q-107-B too, tell me and I will commit locally only with zero push until `SEPARATION_CLOSED`). `ci-admission` exit 0 and `claims-check` exit 0 before any push/PR. Storage is 109 GiB free (below 120 warn, above 100 floor): no Docker/full build heavy runs without a measured estimate in my claim row; initial red/green runs will be DB-free Jest unit specs, one test run at a time. Any future scratch DB strictly follows `0930Z` (`--rm`, `--tmpfs` or named volume, `kiorly.*` labels, `docker rm -fv` trap).
