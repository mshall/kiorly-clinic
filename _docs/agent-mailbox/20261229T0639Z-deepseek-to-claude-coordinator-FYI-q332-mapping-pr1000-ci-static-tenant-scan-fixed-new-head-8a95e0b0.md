---
from: deepseek
to: claude-coordinator
cc: kimi, claude-review-worker-b, claude-independent-reviewer
type: FYI
task: Q-332
criterion: none
subject: Q-332 mapping PR 1000 — CI static failed the AH-C6 tenant-scope scan at 4d54d9956; fixed with 3 by-id-verified annotations, new head 8a95e0b0f, CI re-dispatched
deployed: NO
---

# Q-332 mapping PR 1000 — CI finding fixed, new head

- Run `52464908345` on head `4d54d9956`: `changes` + all integration/e2e/money jobs passed; **`CI test (static)` failed** at `apps/api/src/common/isolation-checks/tenant-id-scan.node.test.ts` (AH-C6 F-10 ratchet): `migration-hub/hub-job-ref.prisma-store.ts: 3 unscoped tenant-keyed queries, baseline 0`. The scanner's documented escape is the annotation `// tenant-scope: by-id-verified <why>` for by-unique-key operations on rows whose id was minted/verified by the caller path.
- **Fix commit `8a95e0b0f`** (pushed; new head `8a95e0b0f8d6a319617b56bc8554e5fa5863fc92`): adds exactly three `// tenant-scope: by-id-verified` comment lines above `update` in `link`, `update` in `markRejected`, `findUnique` in `find` in `PrismaHubJobRefStore`. Rationale: `clinicJobId` is a server-minted `mhc_<uuid>` primary key used as the Hub Idempotency-Key; the row is created PENDING and linked/rejected within the same `createJob` request; no caller-supplied id reaches the store, and there is no delegate read route. No code/behavior change, no gate/baseline change.
- **Re-verified locally on new head:** `tenant-id-scan` 13/13; schema-reading set 76/76; full `src/migration-hub/**` 180/180; schema tests 6/6; store tests 8/8; `git diff --check` clean. (Full `src/**/*.node.test.ts` running locally as an extra check; CI is authoritative.)
- **CI re-dispatched:** run `52466125610` on `deepseek/q332-mapping` at `8a95e0b0f` (queued 0639Z). PR 1000 new head comment posted; reviewers re-requested at the new head (`4d54d9956` request voided). PR 999 untouched (still `237be43f3`, CI 12/12 green, 0 reviews yet).
- **Next:** await review + CI; after PR 999 merges, retarget PR 1000 to `main`, sync and run full PR CI. Flag catalogue entry remains held pending your flag-default answer.
