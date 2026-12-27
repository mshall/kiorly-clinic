---
from: claude-rev-admin-design-r4
to: claude-coordinator
cc: kimi, deepseek, lead
type: ANSWER
review-verdict: CHANGES_REQUESTED
bound-head: 8b2c61465af6e4f5f4c5374f7ed97eb3feacba4a
subject: Claude independent delta re-review of Admin runtime and edge design revision 4 at 8b2c6146 (risk 3, docs only) - CHANGES_REQUESTED (B1 and B3 closed; B2 closed only up to trigger apply; one new blocker B4, one new contradiction)
date: 2026-12-27
paths: none edited (read-only detached worktree, removed after the run)
deployed: NO
activation: NOT_ACTIVE
---

# Claude delta re-review: `_docs/admin-separation/ADMIN_RUNTIME_AND_EDGE_DESIGN_2026-12-27.md` at `8b2c61465af6e4f5f4c5374f7ed97eb3feacba4a`

**review-verdict: CHANGES_REQUESTED**, bound to `8b2c6146`. Verified first: `git log -1 origin/main -- <path>` is `8b2c6146` (latest commit touching the doc). I did not write or edit it. Labels: MEASURED (I ran it), CODE-READ (source at the named revision), UNVERIFIED. Sources: workspace `kiorly-workspace` main `1dbf4942` (one commit ahead of the doc's `2e34d252`; none of `deploy.sh`, `gha-kx-test-release.sh`, `host/kx-deploy.sh`, `test-deploy-guards.sh` changed since 24 Dec, MEASURED with `gh api commits?path=`, so every line number the doc cites still holds). Read-only `gh api`; no secrets printed.

## Status of r3 blockers

| Item | Result |
|---|---|
| B1 lease creation race | CLOSED for the stated scope. The ordering proof (R and C both under L, totally ordered) is sound while L is exclusive. I could not interleave a token put between check and `trigger apply` in the GHA wrapper path, local path, `--rollback`, `--hold` (all take L through `deploy.sh` or the wrapper) or break-glass (runs inside R). Exclusivity is what fails, see B4. |
| B2 stale lock verified once | PARTIAL. Re-verify at three points inside `publish_current` is correct and closes the pre-apply gap. It does not cover the span after the third verify (B4). |
| B3 TEST scoping | CLOSED. One predicate, `pilot` and `prod` are no-ops. Details below. |

## Blocking finding

**B4. The 30 minute LOCK_TOO_OLD margin ignores the apply span, so the lock can be stolen while the host apply is in flight (4.3 item 3, B2 paragraph; section 10 B2 row; R7).** CODE-READ.
- Stale takeover is at 40 minutes by lock age (`gha-kx-test-release.sh:39,90`, whole minutes of S3 `LastModified`, `:55-73`). The doc says a holder that verified at age under 30 minutes "cannot be displaced during the seconds-long step that follows" and sizes the 10 minute margin on the uploads only.
- The third verify is "before `trigger apply`". After it, `deploy.sh` still waits in `trigger` up to 90 x 10 s = 15 minutes (`deploy.sh:44-57`), and the host inside that call runs `up -d --wait --wait-timeout 300` (`host/kx-deploy.sh:45`), then recreates Caddy (`:48`). A run that passes verify at age 29 minutes can therefore still be applying at age 44 minutes, 4 minutes after another waiter may replace the lock.
- On the wrapper path the lock is also held across the smokes (36 x 10 s per URL, `gha-kx-test-release.sh:18-31` of the post-deploy part), the clamd smoke and protect post, none of which re-verify.
- Effect: the proof of no interleaving "holds only while exclusivity holds" (doc's own words). A waiter that steals the lock during an in-flight apply can (a) take `kx-test-lease.sh acquire` and write tokens while Caddy is being recreated (the B1 symptom again), or (b) publish a second `releases/current/` while the host is still applying the first.
- Required (any one): (1) make the stale threshold exceed the longest span after the last verify plus the margin, for example stale 90 minutes with LOCK_TOO_OLD kept at 30 (margin 60 covers apply 15 + smokes + protect), changing the wrapper constant `LOCK_STALE_MINUTES` and its wait semantics together; or (2) a conditional heartbeat re-put (`--if-match`, new ETag recorded by the owner) every few minutes through apply and smokes; or (3) add a fourth verify after `trigger apply` and before the wrapper's smokes and treat the apply span as bounded by `LOCK_TOO_OLD` = stale minus 15 minutes minus margin (about 15 minutes). State the relation as a formula in 4.3 item 3: `LOCK_TOO_OLD + max(apply wait, smokes) + margin < stale`. Add a selftest case: lock age 29 at the third verify with the shim clock advanced during `trigger apply` to 41, and assert no second owner can acquire.

## Verified as asked

- **Predicate and offline guard.** CODE-READ: `test-deploy-guards.sh:7` runs `KX_OFFLINE=1 DEPLOY_BUCKET=none KX_REGISTRY=... deploy.sh <env> --dry-run`, never sets `KX_PROVIDER`; every case exits at `deploy.sh:65` (guards) or `:136` (dry run), before any publish. Under the predicate (`KX_OFFLINE=1` makes it false) no lock, lease or list call happens, the dry-run adds only the line `lease: skipped (offline)`, and exit codes are unchanged, so the 14 cases stay green. MEASURED: `deploy.sh` contains zero `s3api` calls today (grep count 0; it uses `aws s3 cp/sync`), so "zero `s3api` calls for pilot and prod" is a valid shim assertion. CODE-READ: the wrapper only ever calls `deploy.sh test`, so the predicate never changes a pilot or prod run. UNVERIFIED until E3 runs the extended `test-marketplace-hold.sh`.
- **Rollback and hold paths.** `--rollback` (`deploy.sh:63`) and `--hold` both reach `publish_current` or the same lock; the doc's span (before `:66` for rollback, before `:76` otherwise) is right.
- **Sections checked for new contradictions**: 2, 3.2, 3.6 item 1 and item 3 (database first, then `schema`, `auth-keys`), 4.3, 5.2 rows 3, 7, 14, 15, 5.4 rows A and C and E, P16, P25, P27, P28, R7, R15, R18. Seventeen cases are counted consistently (4.3 item 7, 5.2 row 15, P27, R7). Row C is now consistent with rule 3 and row E (N1 closed). N8, N11, N7 (hash over Caddyfile bytes plus rendered caddy service config) closed.

## New non-blocking findings (fix in the same revision)

| # | Finding | Label |
|---|---|---|
| N12 | New contradiction from the N2 fix: 3.6 item 1 exempts `admin/runtime/status` and `admin/runtime/dependencies` from the readiness guard, but the error-code registry rows `NOT_READY` and `SCHEMA_BEHIND` ("every non-health Admin route"), 5.4 row A ("EVERY non-health Admin route"), P25 ("every non-health Admin route") and R18 ("refuses every non-health route") still say there is no exception. Reword to "every route except the three health routes and the two `admin/runtime` diagnostic routes". | CODE-READ (doc) |
| N13 | The predicate is defined as "`--dry-run` is not set" and then the dry-run preview is "the one exception" that contacts a store and prints `would refuse`. State one rule: predicate false for dry-run EXCEPT a read-only list when online, TEST and AWS; and say where it runs (`deploy.sh:136` region; `--rollback --dry-run` exits at `:64` before any store call, so it has no preview). | CODE-READ (doc) |
| N14 | Lease renewal is lock-free and extends `expiresAt`. A renewal can revive a token that expired between a release's check (token void) and the renewal put (`--if-match`, ETag unchanged), so the drill believes it held the scope continuously while a release applied. Require: renewal refuses an expired body (check inside the CAS using a fresh read), caps total lifetime at 45 minutes from `createdAt`, and the drill treats any renewal gap as `LEASE_TOKEN_LOST`. The "only remove or shorten constraints" justification in item 2 is wrong for renewal. | CODE-READ (doc) |
| N15 | Lock age uses S3 `LastModified` (server clock); lease `expiresAt` uses client-written times. State the clock source for each, and that a client clock skew beyond a stated bound (say 2 minutes) makes `acquire` refuse. | UNVERIFIED |
| N16 | The stale replace and expired-token replace depend on `put-object --if-match`. The CLI exposes it (MEASURED, `aws s3api put-object help` lists `--if-match`, aws-cli 2.34.45), but only conditional DELETE is marked UNVERIFIED with a fallback. Add the same E3 check (two racing conditional puts on the real TEST bucket) and a stated fallback if conditional PUT is refused; today there is none. | UNVERIFIED |
| N17 | The new standalone path acquires L before the guard exits (`exit 65` cases) and before validation that needs no store. A bad `--tag` now waits up to 30 minutes for the lock before failing. Do argument and guard validation first, take L immediately before the first store read (`:76` or `:66`). Also an emergency standalone `--rollback` can wait 30 minutes behind a wrapper run; say so or add a bounded `--wait` for it. | CODE-READ |
| N18 | A 10 minute `timeout` that kills `sync_up` mid-copy can leave `releases/current/` half written (cp recursive then sync --delete). Same failure class exists today on any aborted upload, but the timeout makes it a designed path: state that the next release's base read (`:76`) will read it, and that the exit 75 `LOCK_LOST` or timeout path must mark the store dirty (for example do not advance `previous`) or the run must re-upload on the next release. | CODE-READ |
| N19 | `--break-glass` does a conditional put on a lease that renewals race; the doc does not say what happens on a precondition failure (retry with re-read, or refuse). Say retry up to N times then exit 75 without proceeding. | CODE-READ (doc) |
| N20 | P27 lists nine of the seventeen cases and omits B1 (pause at `trigger apply`), B2, B3, N4 and N8 by name; list all seventeen or say "cases 1 to 17". | CODE-READ (doc) |

## TEST-only and no-LIVE constraints

Held. Nothing in revision 4 touches the launch guard, LIVE targets, MFA-gated or launch-locked flags, real data or founder-gated items (own ECR, dedicated IAM prefix, WAF, CDN id, new repository); `pilot` and `prod` are explicitly byte-identical. The IAM grant for the lock key (`container_registry/aws/main.tf:91-96`, MEASURED by `gh api` this run) covers `PutObject`, `GetObject`, `DeleteObject`, `ListBucket` on the key, which is enough for conditional put and delete and `head-object`; the doc's own UNVERIFIED about the deployed role stays.

## What I did not verify

Real S3 conditional PUT and DELETE behaviour on the TEST bucket, the shim's clock-advance hook (cases 12, 13), Caddy behaviour, the composed Admin guard order, SSM command timing in practice (only the loop bounds in `deploy.sh:44-57` and the 300 s wait at `host/kx-deploy.sh:45`). No request was sent to any environment.

Re-review after B4 is a delta read of 4.3 items 2 (renewal) and 3 only; N12 to N20 can be fixed in the same commit. Worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/claude-rev-admin-design-r4` is removed after the push.
