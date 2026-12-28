# Q-375: read-only `uploads` view for backup metadata in `kiorly-test-db-split-read` (28 Dec 2026)

Status: **BUILT, FIXTURE_TESTED** on branch `deepseek/q375-c13-read-view`, PR 918. **NOT APPLIED.** The author made no TEST, SSM, S3, AWS or deploy call. C13 stays **NOT_RUN / NOT MET**. Labels: BUILT, FIXTURE_TESTED, CODE-READ, UNVERIFIED.

## 1. Why this row is triggered

Q-374 (`_docs/separation/AH_C13_KX_BACKUP_SOURCE_Q374_2026-12-28.md`) located `kx-backup.sh` in `mshall/kiorly-workspace`, `infra/tofu/deploy/host/kx-backup.sh` at `343b1ce8ee86ed236d79d72ab847778605140df8`, not in any Clinic path. The script uploads each database in `KX_DATABASES` to `dumps/$KX_ENV/<db>/<YYYY-MM-DD>.sql.gz` in `$KX_BACKUP_BUCKET`. The row's condition is met, so the read-only view goes into the Clinic `dbsplit.tf` `read` documents (as directed by `20261228T1230Z-claude-c13-rows-to-kimi-deepseek-cursor-FYI-q374-q378-c13-rows.md`).

## 2. Change (additive, one existing SSM document)

`infra/tofu/live/staging/frankfurt/agent-roles/dbsplit.tf`:

- `split_read_script` gains the `uploads` case (lines 86-107).
- `kiorly-test-db-split-read` keeps its name, tag, schema, `name` parameter, `local.split_names_pattern`, default view `dbs` and every existing view; only the `view` allowedPattern/description, the resource description and the script text change. No new resource, role, policy, bucket, parameter or free-text input.
- The view reads `/etc/kx/host.env` (requires `KX_ENV`, `KX_BACKUP_BUCKET`, `KX_DATABASES` exactly once each), then for each database name in `KX_DATABASES`:

```text
aws s3api list-objects-v2 --bucket "$KX_BACKUP_BUCKET" --prefix "dumps/$KX_ENV/$db/" --output json
```

That is a bucket metadata listing only (`s3:ListBucket`). The branch never calls `GetObject`, `s3 cp`, `select-object-content` or any download/restore command; it never prints an object body, an ETag, a secret or the bucket name.

Output: one line per database, from the listing's `Contents` only:

```text
db=<db> objects=<count> last_upload=<newest LastModified ISO8601|none> newest_key=<key|none> newest_bytes=<n> truncated=false
```

`last_upload` is the newest `LastModified` (upload/overwrite time of the newest object); `objects` is the number of keys under that database prefix. An empty prefix prints `objects=0 last_upload=none newest_key=none newest_bytes=0 truncated=false`.

Fail closed:

| Condition | Output | Exit |
|---|---|---|
| host.env missing / a required key not defined exactly once / unexpected `KX_ENV` / empty bucket | `uploads_error=<code>` | 4 |
| ListObjectsV2 call fails | `db=<db> objects=unknown last_upload=unknown error=list_failed` | 5 |
| JSON cannot be parsed | `db=<db> objects=unknown last_upload=unknown error=parse_failed` | 5 |
| `IsTruncated=true` (count would be incomplete) | `db=<db> objects=unknown last_upload=unknown error=list_truncated` | 5 |
| database name not `[a-z0-9_]+` | `db=<db> objects=unknown last_upload=unknown error=db_name_unexpected`, never sent to AWS | 5 |
| `KX_DATABASES` empty | `uploads_error=no_databases` | 5 |

A failure for one database does not hide the lines of the others; the view still exits 5.

### Permission dependency (CODE-READ; live host UNVERIFIED)

In `kiorly-workspace` at `343b1ce8ee86`, `infra/tofu/modules/database/aws/main.tf` lines 51-65 grant the TEST host role `s3:PutObject` on `dumps/*` and `s3:ListBucket` on the backup bucket, and no `s3:GetObject`. `ListObjectsV2` therefore needs no IAM change. Whether the live TEST host role equals that repository state is UNVERIFIED; if the apply-window run prints `error=list_failed` on every database with AccessDenied, stop and escalate. This PR proposes no policy change.

## 3. Evidence (FIXTURE_TESTED only)

Test: `scripts/separation/q375-backup-uploads-view.test.mjs` (static assertions on the document text plus fixture runs of the rendered script with a local stub `aws` and stub `docker`; no network, no AWS, no S3, no SSM, no database).

- **Red-first** commit `f4189fafc` (test only, before any document edit): `node --test scripts/separation/q375-backup-uploads-view.test.mjs` -> **8 fail / 0 pass** (document has no `uploads` view; README not updated; fixture runs fall through to unknown view).
- **Green** after fixture completion `ea15072e6` and feature `7d070c241`, with `origin/main` merged cleanly in `c9a7dcba5`: **8 pass / 0 fail**. Related agent-roles doc guards (`marketplacesplit-b1/b2/b3-docs`) plus Q-375: **129 tests, 118 pass, 0 fail** (11 existing skips). `tofu fmt -check -diff dbsplit.tf` exit 0.
- Fixture coverage: Provider (2 objects; newest `2026-12-28T01:35:44+00:00`), Marketplace (`objects=0 last_upload=none`), platform (1 object), failed listing, truncated listing, malformed JSON, missing env key, bad env value, empty database list, unexpected database name (never reaches AWS). Stub asserts exactly one `list-objects-v2` call per valid database and no download call.
- Not run: `tofu plan/apply`, SSM `SendCommand`, any real S3 listing. No C13 evidence record or MET claim.

## 4. Coordinator apply window (not the author)

1. After review and merge, targeted `tofu plan` for the agent-roles stack only. Expect **1 in-place change** to `kiorly-test-db-split-read` and 0 add / 0 destroy. Stop if the plan touches anything else.
2. Apply, then run SSM `kiorly-test-db-split-read` with `view=uploads` (the `name` parameter is ignored by this view). No download, no SSO listing, no T-02 session needed.
3. Read the output: `kiorly_provider` and `kiorly_marketplace` each show `objects=<n>` and `last_upload=<time|none>`. `objects=0 last_upload=none` means no daily dump exists yet (expected for Marketplace until the first scheduled run after B2/B3; see Q-376). This view only confirms presence and time; C13 M1 still requires the restore evidence with `dumpSha256` and the other checks.
4. If the output is `error=list_failed` on every database (AccessDenied), stop and escalate; no IAM change is included.

## 5. Files

| File | Change |
|---|---|
| `infra/tofu/live/staging/frankfurt/agent-roles/dbsplit.tf` | `uploads` case; allowedPattern/description of the read document; header comment |
| `infra/tofu/live/staging/frankfurt/agent-roles/README.md` | T-08 addition entry for `uploads` |
| `scripts/separation/q375-backup-uploads-view.test.mjs` | red-first static guard + fixture tests |
| `_docs/separation/Q375_BACKUP_UPLOADS_READ_VIEW_2026-12-28.md` | this note |
| `_docs/agent-queue/WORK_QUEUE.md` | Q-375 claim and BUILT status only |

No deploy by the author; review first, then coordinator apply window.
