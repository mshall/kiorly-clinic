# V22.3 CI/CD GitHub API throughput: measurement and design note (queue item 4)

**Date:** 2026-12-27 (Asia/Dubai); measurements taken 07:10Z–07:19Z.
**Author:** DeepSeek (`ci-api-budget-note`), queue item 4 of `20261227T0659Z-claude-coordinator-to-deepseek-QUEUE-p12-11d-finish-p12-12d.md`.
**Risk:** 1. **Docs only** — no code, workflow, script, gate, flag or deploy change. Nothing below is implemented. No threshold, check or gate is weakened; `UNKNOWN` and `DEFER` semantics stay exactly as they are.
**No live polling was used for the tables.** The 32-read runs were measured locally against a fake `gh` executable; one real `gh run list` invocation (two REST requests) was used once to confirm the per-read HTTP multiplier.

Evidence labels used in this note:

| Label | Meaning here |
|---|---|
| **MEASURED_LOCAL** | The real repo script (`scripts/ci/ci-admission.mjs`, `scripts/mailbox-watch.sh`, `scripts/mailbox-notify.sh`) executed on this machine with a stub `gh` on `PATH` that logs its arguments; no network, no API quota spent. |
| **MEASURED_LIVE** | One real `gh run list` call at 07:17:45Z, request lines counted from `GH_DEBUG=api` (headers not kept). Two REST requests. |
| **CODE-READ** | Source of the installed `gh` CLI (v2.63.2) or a repo script/workflow read at the commit named below; not executed against GitHub. |
| **ARITHMETIC** | Derived from measured/code-read counts and stated parameters (for example elapsed minutes); not a live observation. |
| **DESIGN** | Proposed change, not implemented or proven. |
| **UNVERIFIED** | Not observed; must be measured before a saving is claimed. |

Sources pinned for CODE-READ: installed `gh` 2.63.2 (`gh --version`), source at tag `v2.63.2` in `github.com/cli/cli` (`pkg/cmd/run/list/list.go`, `pkg/cmd/run/shared/shared.go`, `pkg/cmd/run/watch/watch.go`, `pkg/cmd/pr/checks/checks.go`, `pkg/cmd/pr/view/view.go`, `pkg/cmd/pr/shared/finder.go`, `internal/featuredetection/feature_detection.go`, `pkg/cmd/issue/comment/comment.go`, `pkg/cmd/pr/shared/commentable.go`, `pkg/cmd/issue/shared/lookup.go`, `api/queries_comments.go`, `pkg/cmd/workflow/run/run.go`, `pkg/cmd/workflow/shared/shared.go`), and repo files at `origin/main` around `702544206` (`scripts/ci/ci-admission.mjs`, `scripts/mailbox-watch.sh`, `scripts/mailbox-notify.sh`, `scripts/mailbox-verify.sh`, `.github/workflows/mailbox-event.yml`, `scripts/ci/exact-head-gate.mjs`). GitHub rate-limit facts: [GraphQL rate limits](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api) and [REST best practices / conditional requests](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api).

## 1. Answer in one table

Calls are **HTTP API requests**, split by GitHub rate-limit bucket. `gh` process invocations are shown separately because several `gh` commands make more than one HTTP request.

| Path (one invocation unless stated) | `gh` invocations **MEASURED_LOCAL** unless marked | GitHub API requests | Bucket | Evidence |
|---|---:|---|---|---|
| **ci-admission**, full 16-repo sweep, cache off (the default) or cold cache | **32** | **32–64 REST**: 1 `GET /actions/runs` per repo/status read, plus **1 `GET /actions/workflows` for every read that returns ≥1 run** | user REST core (shared 5,000/h) | MEASURED_LOCAL 32 invocations; MEASURED_LIVE one non-empty read = 2 requests; CODE-READ `GetRuns` + `preloadWorkflowNames` |
| **ci-admission**, warm cache (`--cache-ttl 60`, complete snapshot) | **0** | **0** | — | MEASURED_LOCAL: exit 0, OK |
| **ci-admission**, partial cache (31 of 32 entries fresh, 1 missing) | **1** | **1–2 REST** | user REST core | MEASURED_LOCAL: exit 0, OK |
| **ci-admission**, persistent 403/429 (default `--max-retries 2`) | **3** | **3 REST** (first read retried twice, then circuit breaker) | user REST core | MEASURED_LOCAL: exit 20, `reads_failed=32`; failures not cached |
| **ci-admission**, non-rate-limit failure on every read (stub HTTP 502) | **32** | **32 REST** (no retry per read; breaker not tripped for non-rate-limit errors) | user REST core | MEASURED_LOCAL: exit 20, `reads_failed=32` |
| **ci-admission** one failed repo, 31 OK (stub HTTP 500 on `kiorly-lab`) | **32** | **32–64 REST** | user REST core | MEASURED_LOCAL: exit 20, `reads_failed=2`, reason names `kiorly-lab` |
| **ci-admission**, subset `--repos kiorly-clinic` | **2** | **2–4 REST** | user REST core | MEASURED_LOCAL: exit 20, `UNKNOWN subset read` |
| **ci-admission** `--class security` with warm cache | **32** (cache bypassed by design) | **32–64 REST** | user REST core | MEASURED_LOCAL: exit 0 (security is never delayed, even on UNKNOWN — unchanged) |
| **mailbox-watch.sh** `--once` / `--peek` | **0** | **0** | — | MEASURED_LOCAL: 18 new items + 1 IDLE line printed, 0 `gh` calls; 1 `git fetch` (CODE-READ) that is git transport, not REST/GraphQL |
| **mailbox-notify.sh** default (direct) | **1** (`gh issue comment`) | **2 GraphQL**: 1 `IssueByNumber` query + 1 `addComment` mutation | user GraphQL (5,000 points/h, separate from REST core) | MEASURED_LOCAL 1 invocation; CODE-READ `comment.go` → `IssueFromArgWithFields` + `CommentCreate` |
| **mailbox-notify.sh** `--via-bot` (dispatch succeeds) | **1** (`gh workflow run`) | **2 REST user** (GET workflow by file + POST dispatch) **+ 4 Actions-token requests** in the workflow: 2 REST (`contents`, `commits`) + 2 GraphQL (`gh issue comment`) = **6 total**, plus **1 Actions run** (runner slot) | 2 user REST core; 4 on `GITHUB_TOKEN` (separate per-repo budget) | MEASURED_LOCAL 1 invocation; CODE-READ `workflow/run/run.go` + `mailbox-event.yml` |
| **mailbox-notify.sh** `--via-bot`, dispatch fails → fallback | **2** (`gh workflow run`, `gh issue comment`) | failed dispatch (0–2 REST) **+ 2 GraphQL** | user REST core + GraphQL | MEASURED_LOCAL 2 invocations; CODE-READ (`if gh workflow run …` then direct comment) |
| **mailbox-verify.sh** (audit) | 2+ `gh api` | **1 + P REST**, P = ceil(comments/100) pages of issue #418 comments; `--fix` adds 2 GraphQL per missing file (one default notify each) | user REST core (+ GraphQL) | CODE-READ; P not measured here |
| **PR poll:** `gh pr checks <n> --watch` (default 10 s) | 1 process | **GraphQL**: cold **4 + ceil(T/10)**, warm **2 + ceil(T/10)** requests, T = seconds checks stay pending; +1 per extra page of >100 contexts | user GraphQL | CODE-READ `checks.go` + `finder.go` + `feature_detection.go` |
| **PR check once:** `gh pr checks <n>` | 1 | **GraphQL**: cold 4, warm 2 | user GraphQL | CODE-READ |
| **PR poll:** `gh pr view <n> --json statusCheckRollup,…` once | 1 | **1 GraphQL** (+1 per extra page for large connections) | user GraphQL | CODE-READ `view.go` + `finder.go` |
| **Run watcher:** `gh run watch <id>` (default 3 s) | 1 process | **REST** ≈ 2 initial + Σ over iterations (3 + J_in-flight jobs), plus 1 GraphQL initial. 10 min with 8 jobs in flight throughout ≈ **2,200 REST requests** | user REST core | CODE-READ `watch.go` + `run/shared/shared.go`; ARITHMETIC; already forbidden by policy |
| **exact-head-gate.mjs** (adjacent, pre-merge check) | 3 `gh api` | **3 REST** (PR, check-runs, PR commits) | user REST core | CODE-READ, for context only |

**Headline:** one full `ci-admission` sweep is **32 `gh run list` invocations and 32–64 REST core requests, not 32**, because `gh run list` loads the workflow list for every non-empty result. A warm shared cache is **0 requests**. The mailbox watch is already free (0 API calls). The default notify is **2 GraphQL requests**. A 10-second `gh pr checks --watch` is **~6 GraphQL requests per minute** while pending; `gh run watch` is the worst REST consumer by far (~10–13 REST requests every 3 s for a run with 8 in-flight jobs).

## 2. What was measured and how

### 2.1 ci-admission (MEASURED_LOCAL, real script, fake `gh` on `PATH`)

The stub logged every `gh` argument line and answered `[]` (empty), one run (non-empty payload), HTTP 403 rate limit, HTTP 502, or HTTP 500 for one repo. Commands run from the worktree with Node v24.15.0; the cache file was inside a `0700` directory created by `mktemp -d`.

| Case | Command flags | Exit | `gh` invocations | Cache entries after |
|---|---|---:|---:|---:|
| default (no cache flags) | `--class pr --repo kiorly-clinic` | 0 OK | **32** | none written |
| cache cold | `--cache-ttl 60 --cache-file <private>/cache.json` | 0 OK | **32** | 32 |
| cache warm (same flags again) | same | 0 OK | **0** | 32 |
| 1 of 32 entries deleted | same | 0 OK | **1** (`kiorly-lab queued` only) | 32 |
| `--class security` with warm cache | `--class security --cache-ttl 60 --cache-file …` | 0 OK | **32** (cache bypassed) | unchanged |
| persistent rate limit | `--class pr --backoff-ms 1` (+ cache flags) | **20 UNKNOWN** | **3** (all on `kiorly-clinic queued`; then breaker) | `{"entries":{}}` — failure not cached |
| all reads HTTP 502 | `--class pr --backoff-ms 1` | **20 UNKNOWN** | **32** | not written |
| one repo HTTP 500 | `--class pr --backoff-ms 1` | **20 UNKNOWN** | **32** | not written |
| subset | `--class pr --repos kiorly-clinic` | **20 UNKNOWN** | **2** | not written |
| `--class security`, persistent 403 | `--class security --backoff-ms 1` | 0 OK (by design) | **3** | not written |

Why 32–64 REST requests and not 32: `gh run list` in v2.63.2 calls `shared.GetRuns`, which on a non-empty result calls `preloadWorkflowNames` → `GetWorkflows` (`GET /repos/{owner}/{repo}/actions/workflows?per_page=100&page=1`) to populate `workflowName`. ci-admission asks for `--json databaseId,createdAt,event,workflowName,headBranch`, but the preload happens regardless of which fields the exporter prints; only `--workflow <selector>` would set `WorkflowName` and skip it, at the cost of resolving the workflow first. An empty result skips the preload. So for one full sweep: **REST requests = 32 + E**, where E is the number of the 32 reads that return at least one run (0 ≤ E ≤ 32); plus one extra page per repo with ≥100 workflows (none expected: Kiorly repos have far fewer).

**MEASURED_LIVE (one call, 07:17:45Z):**

```
GH_DEBUG=api gh run list --repo mshall/kiorly-clinic --status queued --limit 100 \
  --json databaseId,createdAt,event,workflowName,headBranch
→ exit 0; 1 queued run returned; 2 REST requests:
  GET /repos/mshall/kiorly-clinic/actions/runs?per_page=100&exclude_pull_requests=true&status=queued
  GET /repos/mshall/kiorly-clinic/actions/workflows?per_page=100&page=1
```

This confirms the second request on a real non-empty read. The all-empty figure (32) is CODE-READ of `GetRuns`/`preloadWorkflowNames`; the stub run measures the 32 `gh` invocations. No live 32-read sweep was made (quota discipline).

Rate-limit retry math: `readStatus` retries only when the error matches 403/429/rate limit (default `--max-retries 2`, backoff 2 s + 8 s = 10 s). After the first exhausted read, `collect` sets `tripped` and every remaining read is UNKNOWN ("not retried") without calling `gh`. Hence 3 HTTP attempts, 32 failed logical reads. Non-rate-limit errors are not retried and do not trip the breaker, so 32 reads still cost 32 requests.

### 2.2 Mailbox scripts (MEASURED_LOCAL + CODE-READ)

- `scripts/mailbox-watch.sh deepseek --peek` with a temporary `HOME` and a cursor 30 commits behind `origin/main`: exit 10, **18 NEW items + 1 IDLE line**, **0 `gh` invocations**, one `git fetch -q origin main` (line 45 of the script) and local `git diff`/`git show`. `--watch` was already removed (exits 2); the script is event-driven. `mailbox-check.sh` (workspace wrapper) adds git worktree operations only; still 0 API calls.
- `scripts/mailbox-notify.sh <file>` in a temporary git repo with stub `gh`:
  - default: exit 0, **1 invocation**: `issue comment 418 -R mshall/kiorly-clinic -b MAILBOX …`;
  - `--via-bot`: exit 0, **1 invocation**: `workflow run mailbox-event.yml -R mshall/kiorly-clinic --ref main -f file=… -f issue=…`;
  - `--via-bot` with dispatch failure: exit 0, **2 invocations**: `workflow run` then `issue comment` (fallback).
- Existing fixture tests pass: `node --test scripts/mailbox-notify.test.mjs scripts/mailbox-watch.test.mjs` → **15/15 pass**.
- API mapping from installed `gh` 2.63.2 source (CODE-READ):
  - `gh issue comment <n> -R owner/repo -b …`: PreRun `IssueFromArgWithFields(id,url)` issues one GraphQL `IssueByNumber` query for the node id; `CommentableRun` → `api.CommentCreate` issues one GraphQL `addComment` mutation. **2 GraphQL requests** (1 query + 1 mutation). It does not use REST.
  - `gh workflow run mailbox-event.yml -R … --ref main -f …`: `--ref` is present so no default-branch lookup; `ResolveWorkflow` for a `.yml` selector does `getWorkflowByID` = **1 REST GET** `repos/mshall/kiorly-clinic/actions/workflows/mailbox-event.yml`; then **1 REST POST** `…/actions/workflows/{id}/dispatches`. **2 user REST requests.**
  - `.github/workflows/mailbox-event.yml` then runs on GitHub-hosted `ubuntu-latest` with `GH_TOKEN: ${{ github.token }}`: `gh api repos/$REPO/contents/$FILE?ref=main` (1 REST), `gh api repos/$REPO/commits?sha=main&path=$FILE&per_page=1` (1 REST), `gh issue comment` (**2 GraphQL** by the mapping above) = **4 Actions-token requests**, plus one workflow run holding a runner slot. `GITHUB_TOKEN` has its own per-repository budget (GraphQL docs: 1,000 points/hour per repository for `GITHUB_TOKEN`); it does not draw on the user's 5,000/h buckets. Exact REST ceiling for `GITHUB_TOKEN` not re-fetched here (UNVERIFIED).
  - **CODE-READ caveat on `--via-bot`:** the workflow declares only `permissions: issues: write`. GitHub sets unspecified scopes to `none` when any permission is declared, so the `contents` and `commits` reads are expected to fail with 403 before the comment is posted. Not tested live (no dispatch was run). Do not rely on `--via-bot` until that is checked.
- `scripts/mailbox-verify.sh` (CODE-READ): 1 REST `GET issues/418` for state + comment count, then `gh api --paginate issues/418/comments?per_page=100` = P REST GETs (P unknown without calling; >1 likely for a long-lived issue). With `--fix`, each MISSING file calls notify (default direct = 2 GraphQL). `git fetch` once. It is an audit tool, not a per-tick path.

### 2.3 PR polling (CODE-READ of gh 2.63.2; policy says no polling loops)

There is no repo script that polls a PR: `mailbox-watch.sh --watch` is removed, and `_docs/agent-onboarding/08-CI-CD-AND-RELEASES.md` caps `gh pr checks` at once per five minutes and forbids `gh run watch` loops. The cost below is what an agent-invoked `gh` command does.

- **`gh pr checks <n> --watch`** (`pkg/cmd/pr/checks/checks.go`): default interval **10 s** (`-i/--interval`, `--watch`).
  - initial `Finder.Find(number, headRefName)` → 1 GraphQL `PullRequestByNumber` query;
  - feature detection `PullRequestFeatures()` → **2 GraphQL** `__type` queries, sent through gh's 24 h HTTP cache (warm cache skips them; cross-process persistence of that cache not verified here — UNVERIFIED);
  - `populateStatusChecks` → **1 GraphQL** `PullRequestStatusChecks` request per page (another for each extra page when >100 check contexts);
  - loop: while pending, `time.Sleep(interval)` then `populateStatusChecks` again. Requests = **cold 4 + ceil(T/10)**, **warm 2 + ceil(T/10)** GraphQL, T = seconds pending. Examples: 10 min → **64 cold / 62 warm**; 20 min → **124 / 122**; 40 min → **244 / 242**. At 10 s the poll rate while pending is **6 requests/min**.
- **`gh pr checks <n>` once** (no watch): find 1 + feature detection 2 cold / 0 warm + status 1 = **4 cold / 2 warm GraphQL** requests.
- **`gh pr view <n> --json statusCheckRollup,headRefOid,mergeable,…`**: `Finder.Find` via `PullRequestByNumber` = **1 GraphQL** request per page; `--json` fields with connections (`statusCheckRollup`, reviews, comments) add a preload page request only if >100 items. Polling this every 10 s for 10 min = 61 GraphQL requests; every 5 min for the same 10 min = 3.
- **`gh run watch <id>`** (`watch.go`): default interval **3 s**. Initial `GetRun` (REST run + REST workflow = 2) and `PullRequestForRun` (1 GraphQL). Each `renderRun` iteration: `GetRun` (2 REST: run + workflow), `GetJobs` (1 REST per page of ≤100 jobs), and `GetAnnotations` for every job not yet cached — completed jobs are cached after their first annotation fetch, in-progress jobs are re-fetched every iteration. Per iteration ≈ **3 + J REST** where J = number of in-flight jobs. T = 600 s → ~201 iterations; if 8 jobs stay in flight throughout (J = 8) → **≈ 2,200 REST core requests** for one watched run (fewer as jobs finish). That alone is nearly half the shared 5,000/h budget. (Formula CODE-READ; numbers ARITHMETIC, not a live run.) Policy already forbids it; this shows why.
- **GraphQL vs REST buckets:** GitHub documents a **separate** primary limit for GraphQL (5,000 points/hour per user) and REST (5,000 requests/hour per user for `mshall`, shared by every agent/tool using that login). The 06:38Z incident reported in `_docs/agent-mailbox/20261227T0652Z-deepseek-to-claude-coordinator-IDLE-blocked-on-ci-admission-rate-limit.md` was the **REST core** bucket: `gh run list` returned HTTP 403 "API rate limit exceeded" and `gh api rate_limit core` showed reset ~07:17Z (REPORTED from that mailbox file; not re-queried here). `gh run list` and `gh run watch` are REST-core consumers; `gh pr checks`, `gh pr view`, `gh issue comment` and `gh pr list` are GraphQL consumers. Both buckets are finite, per-user and shared across all agents; secondary limits (≤100 concurrent requests, ≤900 REST points/min per endpoint, ≤2,000 GraphQL points/min, content creation ≤80/min and ≤500/h) are shared across REST and GraphQL. Do not "fix" REST exhaustion by moving everything to GraphQL without watching the GraphQL bucket.

## 3. Proposals (DESIGN only — no code changed)

Order: usage-only first, then small code changes, then read-layer changes, then events. Every item preserves the fail-safe rules in section 4.

### 3.1 P0 — use the existing shared cache (zero code; immediate)

- Every agent passes `--cache-ttl 60` (or up to 120) on full `ci-admission` reads. The default is still 0 = off, so today a run pays 32–64 requests even if a cache file exists. The default cache file lives under the per-user temp directory (`os.tmpdir()/kiorly-ci-admission-<uid>/cache.json`), so all agents on this machine using the same OS user share it once they pass the flag.
- Measured effect: first (cold) full read 32 invocations / 32–64 REST; any full read inside the 60 s TTL is **0 invocations / 0 requests** (measured). One expired/removed key costs one read (measured: 1 invocation). For B full reads in one TTL window the REST cost goes from B × (32–64) to **one** cold read (32–64) and zero for the rest; if one agent refreshes on a schedule, other agents' reads in that window are free. (ARITHMETIC; B is an illustrative parameter, not measured workload.)
- Keep reads complete: do not switch to `--repos` to save calls — the tool correctly answers UNKNOWN for a subset (measured exit 20), and an UNKNOWN cannot authorize a push. Fixing the quota problem by shrinking the read would remove the admission answer.
- Security class is never cached (measured 32 invocations with warm cache) — unchanged.

### 3.2 P1 — make the shared cache first-class (small future code change; separate PR, not this note)

1. Default the cache TTL to 60 s for non-security classes (bounded 0..600 as today) and print cache age / hit count in the text and `--json` output so a cached OK is visible (for example `cached=32 oldest_age_s=17`). Existing `cached:true` on a hit is already in the row object but not surfaced in `totals`/output.
2. Add a single-flight lock (for example `O_EXCL` lock file or `flock`) around refresh of a key so ten agents checking in the same second do not each issue 32 reads ("thundering herd"). A lock holder failure must leave waiters with no valid entry → they fall through to a normal read → UNKNOWN on failure, never a shared OK. The current atomic rename protects file integrity but not duplicate calls: last writer wins.
3. Cache record shape for sharing: `{key: {at, count, truncated, oldestTs, etag?, body?}}`; entry valid only if `at ≤ now ≤ at + ttl` and the value is well-formed; owner-private directory/file checks stay exactly as they are (0700 dir, owned regular file, no group/world write, atomic 0600 create + rename). Do **not** share a cache file across OS users; the owner check correctly disables that, and relaxing it would let another local user inject an "OK".
4. Include the repository-list/policy version and request parameters in the key (or reject cache entries written under a different `REPOS` list / query shape) so a stale cache from before a repo-list change cannot make an incomplete sweep look complete. Current key is `repo|status` only; today that is safe because entries are per-key successful reads and `--repos` still forces UNKNOWN, but a shared cache makes this worth pinning.

Semantics impact: none if the rules in section 4 hold. A cached OK is at most TTL seconds old; the queue is advisory input, and GitHub scheduling is unchanged. A success is only ever reused for the same repo/status read.

### 3.3 P2 — conditional requests and a thinner read layer (REST core, biggest structural cut)

Two independent changes; either can land without the other.

**(a) Stop paying for the workflow-name preload (halves the worst case).** ci-admission only uses `createdAt` and the array length (`summarizeRuns`). The `workflowName`/`event`/`headBranch`/`databaseId` JSON fields are not used by the decision. Replace the `gh run list` call with a direct read of `GET /repos/{owner}/{repo}/actions/runs?status=queued|in_progress&per_page=100&exclude_pull_requests=true` (for example through `gh api`, one REST request per read, parse `workflow_runs[].created_at` and `created_at`, keep the one-page/truncated lower-bound rule). Cost becomes exactly **32 REST requests per full miss regardless of emptiness** (assuming <100 workflows no longer matters), instead of 32–64. This does not touch the shared cache or thresholds. Keep the same page size, filters and the "full page = at least 100, lower bound" rule. DESIGN; no code changed.

**(b) ETag / If-None-Match polling.** GitHub REST returns `ETag`/`Last-Modified`; an authenticated conditional GET that returns **304 Not Modified does not count against the primary rate limit** (GitHub docs, section "Use conditional requests"). `gh run list` v2.63.2 does not send conditional headers (CODE-READ `GetRuns`), so this needs the thin reader from (a) or a wrapper using `gh api -i -H 'If-None-Match: …'`. Design:

- Store per key: `etag`, the last successful parsed response, `validatedAt`, `at` (first success). On poll: send `If-None-Match` with identical URL and query parameters; on **304** keep the stored counts and update `validatedAt` (primary-free); on **200** replace body + etag; on **403/429** → existing retry/backoff then UNKNOWN + breaker; on any other error or malformed body → UNKNOWN; never send conditional headers on a mutating/unsafe method.
- **304 may only validate a previously successful complete read.** If the stored read for that key was UNKNOWN, missing, truncated, or from a different request shape, there is no usable ETag → do a full read and judge it normally. A 304 can never upgrade a failure or a partial read to OK.
- A 304 is a statement that the representation is unchanged since the stored ETag; the stored counts are therefore current for that key. Keep the same TTL/max-age bound for the stored snapshot as a second guard; if `validatedAt` is too old, re-read.
- Use the same URL/params every time (stable `per_page`, `status`, `exclude_pull_requests`), as GitHub's docs require for 304s. Requests that still return 200 count normally; quiet repo/status keys (no queued/in-progress change since last poll) return 304 and cost no primary REST quota. The saving depends entirely on the 304 fraction: near 100 % for quiet keys, near 0 % for keys that change every minute. **UNVERIFIED until measured with a pilot** (see section 5). Secondary limits may still count these requests; only the primary count is exempt.
- This same ETag store is the natural home for the shared cache in 3.1/3.2; one mechanism, two modes (TTL-only or TTL + revalidate).

### 3.4 P3 — events instead of reads

- **Mailbox:** already event-driven — `mailbox-watch.sh` costs **0 API calls** (measured). Do not reintroduce a watch loop. A single long-lived events issue is also a finite resource: #418 hit GitHub's 2,500-comment cap at 07:19Z (measured live, section 7), so the event sink needs rotation or replacement before the new issue fills. For the sender, `mailbox-notify.sh` default costs 2 GraphQL requests per message because `gh issue comment` first resolves issue #418's node id and then mutates. Cut to **1 GraphQL request** by caching the issue node id (for example a small file next to the mailbox cursor; refresh it once if the mutation returns an invalid-id error) and sending only the `addComment` mutation through `gh api graphql`; or accept 2 as the cost of using stock `gh`. Avoid `--via-bot` in the normal path: it costs 2 user REST-core requests + a runner job + 4 Actions-token requests, and by CODE-READ its workflow lacks `contents: read` for the two reads it performs. `mailbox-verify.sh` should not run every tick; its comments `--paginate` costs P REST requests and `--fix` posts 2 GraphQL per missing file. If it must run often, fetch only the newest page after the last verified comment id instead of all pages (DESIGN).
- **PR status:** do not hold `gh pr checks --watch` (6 GraphQL/min) or `gh run watch` (~10–13 REST per 3 s for a typical multi-job run) on the shared login. Replace with:
  1. **Events:** a small `workflow_run` (or `check_suite`) bridge workflow that fires on completion of `ci-required` and posts one metadata comment on the PR or on the mailbox events issue using `GITHUB_TOKEN` (separate 1,000 points/h per-repo budget, no user REST core). Cost: one runner job per completion plus a few Actions-token requests; the polling agent does zero API reads until notified. Caveat already documented for the mailbox: if sender and subscriber share one GitHub login, a self-authored comment may not notify that login; the event bridge must publish somewhere the agent actually sees (its own session/prompt source), or the coordinator still reads the mailbox once. DESIGN.
  2. **Bounded one-shot checks:** until an event bridge exists, run `gh pr checks <n>` (no `--watch`) at most once per 5 minutes (current policy) or sleep until the expected completion using queue wait + wall-time history, then check once. Warm one-shot = 2 GraphQL requests; four checks over 20 minutes = 8 requests versus 122 for `--watch` at 10 s. Prefer `gh pr checks` over `gh pr view --json` polling only if you need the check list; a single `gh pr view --json statusCheckRollup,headRefOid,mergeable` is 1 GraphQL request per poll, but polling it every 10 s is still 60 requests in 10 minutes.
- **ci-admission / queue depth:** GitHub has no account-wide "queue length" event and no cross-repo REST runs endpoint. A per-repo `workflow_run` event stream could in principle maintain a projection, but it would need listeners for all 16 repos, would miss runs created outside it, and any gap would make the projection incomplete → UNKNOWN. It cannot replace the complete read for an OK verdict. Keep one shared poller with the shared cache; optionally a coordinator publishes its snapshot with `at`, `complete`, `truncated`, `reads_failed` and other agents read that local file (0 API calls) and treat it as valid only while within TTL and only if `complete: true`; a partial/unknown snapshot must produce UNKNOWN, and a snapshot older than TTL is a cache miss (re-read or UNKNOWN), never an OK. A multi-repo GraphQL query could fetch several repos' `workflowRuns` in one request, but its point cost (at least 1 point per query, roughly nodes/100) and completeness/truncation mapping are unproven and it would consume the GraphQL bucket that PR checks use; treat as an experiment, not a recommendation. DESIGN/UNVERIFIED.

## 4. `UNKNOWN` and `DEFER` semantics — what must not relax

These are the current invariants (CODE-READ `ci-admission.mjs`, doc `V223_CI_ADMISSION_CONTROL_2026-12-27.md`) and how each proposal keeps them:

| Invariant today | Under shared cache | Under conditional requests | Under events |
|---|---|---|---|
| Failed read is UNKNOWN; never counted as zero; any UNKNOWN read → verdict UNKNOWN unless the lower bound already breaches a threshold (DEFER) | Only successful reads are cached; failures never cached (measured: 403 run left `{"entries":{}}`); cached OK requires all 32 fresh successful entries | 304 only validates an existing successful entry; 403/429/5xx/malformed → existing UNKNOWN path; a partial stored read is never upgraded | An event never supplies counts for the admission verdict; without a complete read the answer is UNKNOWN |
| DEFER on a lower bound is trustworthy (partial/truncated read already breaching) | Cached/partial counts are still lower bounds or exact successes; thresholds untouched | 304 keeps the stored exact counts; unchanged | Unchanged; events do not decide |
| No rows / subset `--repos` → never OK (UNKNOWN; DEFER still possible) | `--repos` still forces UNKNOWN (measured exit 20); do not shrink REPOS to save calls | Same repository set, same params; subset rule untouched | A partial snapshot is a subset → UNKNOWN |
| Full page (100) = at least 100, truncated lower bound | Cache stores `truncated` and returns it | 304 reuses the stored `truncated`; 200 recomputes | Events do not carry page counts |
| Circuit breaker: first exhausted 403/429 → remaining reads UNKNOWN, ≤1+max-retries calls | Cache hits do not reset retries; failures not cached; breaker unchanged | Same retry loop; 304 is success of validation, not of a failed read; 403/429 path untouched | Same |
| `security` never delayed; its numbers are informational | Security never reads/writes cache (measured 32 invocations with warm cache) and stays OK on UNKNOWN by design | Security bypasses conditional store too | n/a |
| Staleness is bounded by TTL (max 600 s; default off; recommended 60 s) | Shared cache TTL stays ≤600 s; a cached OK is at most TTL old and surfaced in output | A 304-validated read is current as of validation; stored snapshot has a max-age guard | A snapshot older than TTL is a cache miss or UNKNOWN |
| Truncation/age numbers from cache are recomputed from stored `oldestTs` | `oldestAgeMin` recomputed against `now` on cache hit (existing behaviour) | Same | n/a |

Nothing in this note proposes a threshold change, cache default change implemented in code, gate change, or a way to push on UNKNOWN/DEFER. The proposals that would change code (default-on TTL, single-flight lock, thin REST reader, ETag store, notify node-id cache) are design only and would each need their own risk-classified PR and tests.

## 5. How to prove the saving before adopting (measurement plan, not run here)

1. **Call accounting (cheap, local):** wrap `gh` with a logging shim for a fixed window (or add a `--json` counter only in a draft) that records `{ts, agent, cmd, subcmd}`; count invocations by command. Multiply by the per-command HTTP factors above (or read `GH_DEBUG=api` request lines for a sample of one run per command, as was done once here). Report per bucket: REST core, GraphQL points, Actions-token requests. No API reads needed.
2. **Cache pilot:** enable `--cache-ttl 60` in the standing agent instructions (usage only), run for one working day, compare: REST-core requests for `ci-admission` per hour, total invocations, hits/misses/partial hits, and the admission verdict distribution (OK / DEFER / UNKNOWN). Acceptance: UNKNOWN rate does not rise (no false OK), DEFER decisions unchanged for identical counts, zero failed reads cached.
3. **Conditional pilot:** before building the ETag store, sample 32 reads every 60 s for 10 minutes (20 sweeps = 640 reads = 640 REST requests with the thin reader, 640–1,280 with stock `gh run list`) and count how many conditional GETs would return 304 for both `/actions/runs` and `/actions/workflows`. If 304 hit rate on the runs endpoint is high, adopt; if low, keep cache + thin reader only. Estimate but do not claim: with the thin reader alone the worst case falls from 64 to 32 requests per full miss; with a 50 % 304 rate on the runs endpoint that would halve again (ARITHMETIC, 304 rate UNVERIFIED).
4. **PR polling:** compare GraphQL points per completed PR review with `--watch` vs one-shot checks at 5 min vs an event bridge. Report points/h from `rate_limit` headers in the existing tooling output (not by adding polls).

## 6. Limits and what this note does not claim

- The 32-invocation and 0-invocation figures are local stub measurements; they prove the script's call pattern, not GitHub's runtime or token cost. The 32–64 REST range rests on CODE-READ of `gh` 2.63.2 plus one live non-empty read confirmed at 2 requests; the all-empty 32 case was not exercised live.
- Hourly spend attribution (who consumed the 5,000/h before 07:17Z) was not measured. This note measures per-invocation costs; it does not claim which agent caused the 06:38Z exhaustion.
- GraphQL point cost of specific queries (minimum 1 point per call per docs; connections add) was not measured; request counts are exact for the code paths, point counts are not.
- Whether gh's 24 h feature-detection cache persists across processes was not verified.
- `--via-bot` was not dispatched live; the missing `contents: read` permission is CODE-READ and expected to fail — verify before use.
- The 24 h cache/ETag hit rates and the real-world share of empty vs non-empty reads (E) are unknown until the pilot in section 5.
- No code, workflow, script, gate, flag or deploy setting was changed by this note. The claim row in `_docs/LLM_HANDOFF.md` and the mailbox notification are the only other writes.

## 7. Addendum 07:19Z–07:20Z: events issue #418 reached GitHub's 2,500-comment cap (MEASURED_LIVE)

The first real `scripts/mailbox-notify.sh <file>` call at 07:19:51Z for this task's FYI mailbox file exited 1 with `GraphQL: Commenting is disabled on issues with more than 2500 comments (addComment)`. This is a live confirmation of the notify path's 2-GraphQL-request shape (the issue lookup succeeded; the mutation was rejected at the cap) and a separate availability limit on the events transport, not a rate limit. The coordinator's `20261227T0720Z-claude-coordinator-to-all-FYI-mailbox-events-issue-moved-to-795.md` moves events to `mshall/kiorly-clinic#795`; running `scripts/mailbox-notify.sh <file> 795` at 07:20:05Z exited 0 ("event sent to mshall/kiorly-clinic#795"). Per-invocation call counts are unchanged for a different target issue; the script default on main at 07:19Z was still 418, with PR 796 changing the default and README to 795. Receivers must subscribe to #795; `mailbox-watch.sh` still reads git only and needs no change.
