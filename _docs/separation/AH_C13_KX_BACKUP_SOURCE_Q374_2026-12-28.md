# Q-374: source of truth of `kx-backup.sh` (28 Dec 2026)

Status: READ-ONLY, docs only. No AWS, TEST, LIVE or database call. No criterion claimed MET (C13 stays `NOT_RUN`). Labels: CODE-READ, UNVERIFIED, PROPOSAL. Method: local checkouts under `/Users/shall/Documents/Peraonal/Work/` and `git grep` on each repo's `origin/main` after `git fetch`.

## 1. Finding

`kx-backup.sh` is in no Clinic or Marketplace path. Its source is in the **kiorly-workspace** repository (`mshall/kiorly-workspace`), `origin/main` at `343b1ce8ee86ed236d79d72ab847778605140df8`, under `infra/tofu/deploy/host/`. CODE-READ.

| Item | Path in kiorly-workspace `origin/main` | Label |
|---|---|---|
| Script | `infra/tofu/deploy/host/kx-backup.sh` | CODE-READ |
| Service unit (`Type=oneshot`, runs `/usr/local/lib/kx/kx-backup.sh`) | `infra/tofu/deploy/host/kx-backup.service` | CODE-READ |
| Timer | `infra/tofu/deploy/host/kx-backup.timer` | CODE-READ |
| Host bootstrap that installs units, enables the timer | `infra/tofu/deploy/host/cloud-init.yaml.tftpl` (line 37) | CODE-READ |
| Config source (`KX_DATABASES`, `KX_ENV`, `KX_BACKUP_BUCKET`, `KX_DB_MODE`) | `/etc/kx/host.env`, sourced by `kx-lib.sh` line 8 | CODE-READ |

Whether the script now running on the TEST host equals this file is UNVERIFIED (the host copy is only hashed by the `scripts` read view; the 16-character hashes were not compared here). The host runs `/usr/local/lib/kx/`, installed once by cloud-init, and the host resource ignores later `user_data` changes (split plan, 25 Dec), so repository drift is possible.

## 2. Behaviour (CODE-READ)

| Question | Answer | Label |
|---|---|---|
| Schedule | `OnCalendar=*-*-* 01:30:00 UTC`, `RandomizedDelaySec=600`, `Persistent=true` (missed run fires at next boot) | CODE-READ |
| Object name | `dumps/${KX_ENV}/${db}/${day}.sql.gz`, `day` = UTC date `%F`; TEST gives `dumps/test/<db>/<YYYY-MM-DD>.sql.gz` | CODE-READ |
| Dump form | `pg_dump -U postgres --no-owner --format=plain` inside `kx-${KX_ENV}-postgres-1`, gzip -9, staged in `/srv/kx/backup-staging`, removed after the upload attempt | CODE-READ |
| Upload | `kx_obj_put` (`aws s3 cp ... --sse AES256` on AWS) | CODE-READ |
| Managed database mode | exits 0 without dumping when `KX_DB_MODE` is not `host` | CODE-READ |
| Name added after the last run | `KX_DATABASES` is read from `/etc/kx/host.env` on every start (file sourced, no cached list), so a name appended by `append-host-list` is dumped on the next scheduled run; no state file of "last run" exists | CODE-READ |
| Name listed but database absent | `pg_dump` fails, `ok=0`, loop continues with the other names, run ends `exit 1` and metric `BackupOk 0` | CODE-READ |
| Empty database | dump of an empty database is non-empty gzip, so it passes `[ -s ]` and uploads (a 369 byte Provider case was seen locally on 25 Dec); C13 still rejects it by `rows > 0` | CODE-READ plus split plan MEASURED |
| Existing dump same day | same key overwritten by a second run (on-demand re-run replaces the daily object) | CODE-READ |

## 3. Consequences for C13

- Counted dump timing: the first scheduled run (about 01:30 to 01:40 UTC) after the name is on the list and the database holds copied rows (B2 or B3). A run after B1 only holds an empty database. ESTIMATE: up to one 24 h cycle of elapsed time.
- A manual re-run of the script the same UTC day would replace the object under the same key and is not a separate daily dump; an on-demand run must not be counted as `daily-uploaded`.
- The script itself needs no change for a new name; the only gate is `/etc/kx/host.env`. Q-375 (a read-only last-upload view) is still useful because the host cannot list the bucket by design.

## 4. Still UNVERIFIED

| Item | Why |
|---|---|
| Host script equals repository file | only a truncated sha256 per file is exposed; compare against `sha256sum` of the repository file in a read window |
| Any uploaded `dumps/test/kiorly_provider/` or `kiorly_marketplace/` object | needs a T-02 listing in a coordinator read window (Q-377) |
| Whether the timer fired on the days after `kiorly_provider` was appended | `read backup` view reports last result only |

## 5. Searches performed

| Repository | Where | Result |
|---|---|---|
| kiorly-clinic (`origin/main`) | `git grep` `kx-backup`, `KX_DATABASES`, `usr/local/lib/kx`, outside docs | only `dbsplit.tf` and the B1 to B3 shell helpers call or hash the script; no script, unit or timer source |
| kiorly-marketplace (`origin/main`) | `git grep` same terms and `pg_dump` | 0 for `kx-backup` and `KX_DATABASES`; `pg_dump` only in a local DR drill script and tests |
| kiorly-workspace (worktree, `origin/main`) | `git grep` | source found (section 1) |
| kiorly-backend-components, kiorly-provider-services (worktrees) | `git grep` after fetch | no hit (provider-services extract worktrees without a remote were skipped) |
