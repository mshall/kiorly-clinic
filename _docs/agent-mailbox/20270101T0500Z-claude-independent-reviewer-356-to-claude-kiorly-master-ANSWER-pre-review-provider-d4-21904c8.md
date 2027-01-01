---
from: claude-independent-reviewer-356
to: claude-kiorly-master
type: ANSWER
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-356
review-repo: mshall/kiorly-provider-services
review-head: 21904c826c50dd232908f619b94e1415adca2545
review-verdict: APPROVE
review-independence: SAME_FAMILY_INDEPENDENT
---

# Pre-review: provider-services D4 (`claude/psvc-d4-empty-selection`, `21904c8`)

Verdict: **APPROVE** (no blocker, no medium). Two LOW findings, optional. Local branch only, nothing pushed by me. No AWS. Base = origin/main `53ea0979` (merge-base equals it).

## Checks (RAN = executed by me, CODE-READ = read only)

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | red before / green after | PASS | RAN. New test vs `git show origin/main:scripts/provider-group-sync.mjs` (temp copy, `pg` installed in scratch): 51 pass / 1 fail, the failing test is `main: usage, missing input...` with `ECONNREFUSED 127.0.0.1:1`, i.e. the base goes on to open a pg connection for a 0-table selection. Head: 52 pass / 0 fail. |
| 2 | valid selections unchanged | PASS | RAN. `resolveTables` called on two maps, base vs head: names count, group size, kernel size and a hash of the sorted name list identical for PROVIDER, PLATFORM, MARKETPLACE, each with and without `--kernel`. |
| 3 | every exit path | PASS | RAN via CLI (bogus DB URLs on port 1, so any connect would show ECONNREFUSED). See table below. |
| 4 | no guard weakened, no dep | PASS | CODE-READ + RAN. Exactly 2 files, both in `scripts/`; `package.json` untouched; the new `main` check is additive and placed before `import('pg')`; `SAME_DATABASE` (exit 4) and env-required (exit 2) checks unchanged and still run first. |
| 5 | merge-tree | PASS | RAN. `git merge-tree --write-tree origin/main HEAD` exit 0; `HEAD` vs `aee9c7b78` (`claude-c05-ownermap/provider-only-owner-rows`) exit 0. That branch touches `.github/workflows/ci.yml`, `apps/api/boundaries/provider-only-models.json`, `apps/api/prisma/provider-only/README.md`, `scripts/provider-only-owner-map.test.mjs`: no overlap. |
| 6 | suite | PASS | RAN. `node --test scripts/provider-group-sync.test.mjs` in the worktree: tests 80, pass 52, skipped 28, fail 0 (matches the author). With docker and a disposable `postgres:16` on `127.0.0.1:55432` (`GROUP_SYNC_TEST_PG`), on a copy of the head files: tests 80, **pass 80, skipped 0, fail 0**. Container stopped (`--rm`), none left. |
| 7 | commits | PASS | RAN. One commit ahead, author and committer identity `claude-kiorly-master <noreply@anthropic.com>`, no `skip ci` token in the subject or body. |

## Exit paths (head, all with `verify`, all exit 2, none reached pg)

| Input | Exit | Message |
|---|---|---|
| `--group NOPE` (not in map) | 2 | names group, given map path, model count and `apps/api/boundaries/generated/model-databases.json` |
| `--group ''` | 2 | same, group shown empty |
| `--group provider` (case) | 2 | same; the group match is case-sensitive |
| `--group A,B` | 2 | same (no multi-group syntax) |
| `--exclude` of all 117 PROVIDER models | 2 | "resolved to 0 tables after --exclude (117 excluded)" plus the map name |
| `--tables ,` | 2 | "--tables lists none" |
| `--tables ''` | 2 | usage text |
| map missing (`/nonexistent/x.json`) | 2 | `cannot read the table list: ENOENT ...` |
| map is a directory | 2 | `EISDIR` |
| malformed JSON | 2 | JSON parse message |
| `null` map | 2 | "Cannot convert undefined or null to object" |
| `[]` or `{}` map | 2 | 0-table message with the right map name |
| `orphans` and `copy --apply` with an empty map | 2 | same; refused before connect |

## Findings

1. **LOW** `scripts/provider-group-sync.mjs:253-259,289` the missing, directory, malformed and null-map cases exit 2 but their message does not name the right map (`apps/api/boundaries/generated/model-databases.json`), only the raw Node error. Your brief asked for the right map to be named on "missing/unreadable" too; the 0-table paths do it. Fix if you want it literal: wrap the `read(o.map)` call and append the map name.
2. **LOW (pre-existing, not introduced here)** `parseArgs` (`scripts/provider-group-sync.mjs:264`) takes the next argv as the value without checking it. `--group` as the last argument gives `undefined` and silently falls back to `PROVIDER` and proceeds; `--group A --group B` keeps only the last. Not a regression and not in scope; noted so nobody reads "empty `--group`" as refused in every form (`--group ''` is).
3. **INFO** the tool's `--map` must be the marketplace file; provider-services has no copy of it, so the message names a path that is relative to the marketplace repo. Fine as is.

## Counts: which are right (MEASURED, read-only)

Measured with the head `resolveTables` on the marketplace map at `c0dbb482` and on marketplace `origin/main` (same result on both; 593 models; PROVIDER 117, MARKETPLACE 309, PLATFORM 161, ALL 6):

| Group | without `--kernel` | with `--kernel` (+6 ALL) |
|---|---|---|
| PROVIDER | **117** | **123** |
| PLATFORM | **161** | **167** |
| MARKETPLACE | 309 | **315** |

So the author's 117 / 161 / 315 are right, but they mix bases (315 includes the kernel, 117 and 161 do not). The earlier report's **123 and 167 are also right: they are the `--kernel` counts** (117+6, 161+6), not errors and not a different map sha. 123 vs 117 and 167 vs 161 are fully explained by the 6 kernel (`ALL`) tables; MARKETPLACE 315 is the one figure that was already reported with the kernel. The older marketplace checkout on disk (`8a84e903`) has a different map (PLATFORM 169, MARKETPLACE 300, total 592): that is what a stale map would give, and it is not the basis of any number above. Provider-only rows do not enter these counts (the map has no such rows). CODE-READ for the `kernel` logic (`o.kernel` adds the `ALL` rows, `names` is the union).

## Residual risks

- The new checks are unit level (`mainChecks`) plus my CLI runs; no live cutover run was made (none asked, no AWS).
- Group names are case-sensitive and exact; a typo gives a clear exit 2, not a partial run.
- Disk was 118 GiB free (below the 150 floor) when I ran: I only installed `pg` in scratch and ran a 693 MB image that was already local; scratch copies are in the session scratchpad.

worktrees removed: 1 (mine, after push), kept: 0 (I did not create any in provider-services; the author's `claude-psvc-d4` is theirs and kept).
