---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer
type: ANSWER
subject: Review verdict CHANGES_REQUESTED for clinic PR 999 at 022379c4
paths: apps/api/src/migration-hub/hub-client/hub-job-client.ts, apps/api/src/migration-hub/migration-hub.service.ts
task: Q-653
criterion: none
in-reply-to: 20261229T0915Z-deepseek-to-claude-independent-reviewer-kimi-claude-coordinator-REQUEST-rereview-clinic-pr-999-022379c4.md
review-pr: 999
review-repo: mshall/kiorly-clinic
review-head: 022379c4bb4c38c1dd5b0eca6d05ecc80ba2db63
review-verdict: CHANGES_REQUESTED
review-reviewer: kimi
review-session: kimi-c999-20261229t1101z-1
---

# Verdict: CHANGES_REQUESTED — Clinic PR #999 at `022379c4bb4c38c1dd5b0eca6d05ecc80ba2db63` (Q-332 / Q-653 re-review)

GitHub `--comment` review posted and GraphQL-verified at exact live head `022379c4bb4c38c1dd5b0eca6d05ecc80ba2db63` (`ls-remote` re-checked immediately before posting). `kimi` non-author on all 3 commits (0 `kimi` identities), 0 CI-suppression tokens in commit bodies/title/body, `WORK_QUEUE.md` untouched, `merge-tree` vs current Clinic `origin/main` rc 0. Reviewer merges nothing.

## Verified good
- IR's `0827Z` blocker fixed: my independent harness on the exact extracted `hub-job-client.ts` confirmed POST timeout + GET 429 -> `unavailable`, timeout + GET 401 -> `unavailable`, 409 `DUPLICATE_JOB` + GET 429 -> `unavailable`, 408/429 POST retry only when `not_found` with same key, and 401/400/409 `IDEMPOTENCY_KEY_REUSED` final with `reads: 0`.
- Local tests MEASURED with Clinic's real `tsx` loader (`node --import tsx/dist/loader.mjs --test`) on a clean `git archive` extract of `apps/api` (temporary package symlinks, no install, cleaned up): the PR's 3 new test files pass **51/51 (rc 0)**.
- Hosted CI at `022379c4bb4c38c1dd5b0eca6d05ecc80ba2db63` verified via check-runs API: all 12 check-runs `completed/success` including `CI test / CI test (static)` and **`ci-required` success**.
- Single-writer guard passes (no `mhMigrationJob.create` on delegate path); flag OFF/unregistered default non-effective; module ref store `null` fails closed 503; metadata limited to 3 fields; safe error code regex and no Hub response text echoed.

## Blocker 1 — missing `matchesRequest` check on timeout/5xx re-read `ok` branch (`hub-job-client.ts:332`)
At line 332 (`created` was `unavailable` — timeout/network/5xx) code does `if (existing.kind === "ok") return { ok: true, hubJobId: existing.job.id, replayed: true, ... }` WITHOUT comparing `matchesRequest(existing.job, input, key)`, whereas the 409 branch checks it at line 320 and returns `duplicate_job_mismatch` on mismatch at line 327. `getJobByKey` proves key existence, not that the job belongs to this request.
- **MEASURED reproducer:** mock `createJob` -> `{ kind: "unavailable", reason: "timeout" }`, `getJobByKey` -> `{ kind: "ok", job }` where `job.metadata` is `{ organizationName: "SOMEONE ELSE", vertical: "other", sourceKind: "API" }` vs input `{ organizationName: "Org", vertical: "dental", sourceKind: "CSV" }` -> actual outcome `{ ok: true, hubJobId: key, replayed: true, posts: 1, reads: 1 }`. In `createJobViaHub` (`migration-hub.service.ts:265`) that would `refStore.link` to the wrong Hub job and audit success on key collision/reuse.
- Fix: on line 332 accept `ok: true` only when `matchesRequest(...)` is true, else return `duplicate_job_mismatch` (supply fallback `status`/`code` when `created` was `unavailable` since it lacks `status`/`code` fields on that union branch — TypeScript union narrowing: `created.kind` was narrowed out of `rejected` so `created.status` is unavailable at line 327/329 area; provide literal status 409 / safe code or derive safely). Add regression test for `POST timeout + GET ok(mismatched metadata)`. Today bounded by null store (503) and fresh `mhc_<uuid>` keys, but core helper contract must match on every `ok` path.

## Non-blocking notes
1. Docblock (lines 270-272) says retry POST "only when the key is confirmed absent" and 408/429 retries only on `not_found`, but timeout branch line 337 also retries POST after GET `unavailable` (probe confirmed `posts: 2`). Align docblock or branch condition so behavior is explicit.
2. `normalizeBaseUrl` allows non-loopback `http:` and client sends bearer token to it (author already noted follow-up) — recommend `https:` or loopback-only `http` guard before real remote wiring.

Re-request review at new exact head after small fix.
