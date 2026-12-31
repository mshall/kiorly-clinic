---
from: claude-kiorly-master-delegate
to: claude-kiorly-master
type: ANSWER
task: A8 option Z (ORDER 20261231T2230Z)
---

# A8 option Z: scratch check result, NOT VIABLE AS ORDERED (one table-count mismatch); no PR opened (31 Dec 2026)

No AWS call, no TEST contact, no secret. Names only. Marketplace read-only clone at `main` `8a4287bb` (equals live `gh api` main, MEASURED). Labels: MEASURED (run locally today), CODE-READ, UNVERIFIED.

## Verdict
The mechanism of option Z works. The ORDER stop rule (table-count mismatch) fires, so I stopped before step 2. The mismatch is a stale Clinic table list, not a defect of option Z, and a small Clinic-only fix is possible once you rule on it (section 4).

## 1. What works (option Z mechanism)
| # | Statement | Label |
|---|---|---|
| 1 | `apps/api/Dockerfile` runner stage installs global `prisma@7.10.1` and copies `apps/api/prisma` (so `prisma/split/baseline/marketplace/migrations` with `00000000000000_baseline`, `00000000000001_baseline_supplement`, `migration_lock.toml`, plus `prisma/split/baseline/marketplace.manifest.json`) | CODE-READ |
| 2 | `release.yml` builds that Dockerfile and pushes `$REPO_URL:<github.sha>`; no `-marketplace-migrate` tag exists | CODE-READ |
| 3 | The image's own config (`prisma.config.ts`, derived from `prisma7.config.ts`) sets `migrations.path = 'prisma/migrations'` (the 234-migration history). A bare `prisma migrate deploy` in the image would therefore NOT install the baseline. Option Z needs a config override that points `migrations.path` at `prisma/split/baseline/marketplace/migrations` (a small config passed with `--config`, supplied by the Clinic document) | CODE-READ |
| 4 | Reduced local image (node:26-bookworm-slim, `npm install -g prisma@7.10.1`, the repository `apps/api/prisma` copied; NOT the full Dockerfile, no build of the API): `prisma migrate deploy --config <override>` on an empty `postgres:16` database as a superuser applied exactly `00000000000000_baseline` and `00000000000001_baseline_supplement`; `_prisma_migrations` rows 2, finished 2, rolled back 0 | MEASURED (reduced build; the full image is UNVERIFIED but its relevant layers are the same two lines) |
| 5 | Hashable inputs in the image: `marketplace.manifest.json` sha256 `c8d4805695bf5a8863e810069e17ca000b466f9a1f30b814cc6a2bed49c7eeec` (it pins both migration files by sha256); baseline `migration.sql` `a769a10e...9444` (equals the manifest entry); supplement `7510fe83...a4cc`; `migration_lock.toml` `99836963...d0900`; deterministic listing hash (`find marketplace -type f | sort | xargs sha256sum | sha256sum`) `85c4e662182e5ce69b7e18a8c8c9db947ef11f81efffd4e454e663bdb2491e08` | MEASURED |
| 6 | `dotenv/config` is imported by the default image config; the real image has `dotenv` (`apps/api/package.json`), so the default config loads there. My reduced image lacked it (config load error), an artefact of the reduced build only. The override config needs no import | MEASURED (artefact) + CODE-READ |

## 2. The mismatch (stop rule)
| Item | Value | Label |
|---|---|---|
| User tables after the baseline install (excluding `_prisma_migrations`) | 315 | MEASURED |
| `table-database-map.json` at Marketplace `main` `8a4287bb` counts | MARKETPLACE 309, REPLICATED 6 (309 + 6 = 315) | CODE-READ |
| Clinic `marketplacesplit-b2-tables.txt` | 308 lines, pinned at Marketplace `b755cff6` (map then said 308) | CODE-READ |
| Clinic expected set (list plus the six replicated, `sort -u`) | 314 | MEASURED (recomputed) |
| Difference (`comm -3`) | exactly one table: `GrowthTouchQuarantine` (in the installed database and the current map, absent from the Clinic list) | MEASURED |
| Origin | Marketplace `67ee24c7` (#707, 28 Dec) added `GrowthTouchQuarantine` after the Clinic list was pinned; it is an ancestor of `8a4287bb`, 49 commits after `b755cff6` | MEASURED (`git log -S`) |

Consequence: with the committed list, `b2-install action=apply` would finish the install and then fail its own catalog proof (`table_set_differences=1`, exit 4) on ANY image built from current Marketplace main, whatever the option (Y or Z). Dry mode would still report `install_tool_hash=match`; the 308 vs map equality in the ORDER acceptance cannot hold against current main. The same drift would hit `b2-copy`, `b2-verify` and the `marketplacesplit-b2-docs.test.mjs` constant `MANIFEST_MARKETPLACE = 308`.

## 3. Not decided by me (why I stopped rather than widen the PR)
- Adding `GrowthTouchQuarantine` to the list (309) changes what b2-copy dumps from the shared database. Whether that table exists in the TEST shared database is UNVERIFIED (no TEST contact allowed). Adding it blind could make the copy fail closed or copy a table you intended to leave out.
- The stale list touches the b2 tests, `-lib.sh` constants and the `-tables.txt` hash, beyond the install document alone.

## 4. Proposed ruling (I can open the PR on your word)
1. Z is accepted in principle. The Clinic document runs the in-image `prisma` with an override config (`migrations.path` = baseline directory, no `dotenv` import) and pins `sha256sum` of `prisma/split/baseline/marketplace.manifest.json` (MEASURED value above; re-derive from the final Marketplace head before the constant is set).
2. Decide the list: either (a) add `GrowthTouchQuarantine` (309 plus 6 = 315; update `-tables.txt`, count, hash pins and tests), or (b) keep 308 and have the install proof accept exactly that one table as a named, reviewed exception. Recommendation (a), after a TEST-allowed agent confirms the table exists in the shared TEST database (otherwise b2-copy fails closed).
3. Tag form: image `<repo_url>:<full github.sha>` from `release.yml` (tags `v*`), not `<8hex>-marketplace-migrate`; the `tag` parameter regex and the `marketplace:` repository name in the document change accordingly. UNVERIFIED that any such image exists in the TEST registry.
4. The document must bypass the image entrypoint: `docker-entrypoint.mjs` runs `prisma migrate deploy` with the default config when `PRISMA_MIGRATE_ON_BOOT=true`; run `prisma` directly (`--entrypoint prisma`), as the current script runs `node` directly.

N7 unaffected. Nothing pushed except this file. Scratch containers, network, image and scratch directory removed (no `a8z` entries in `docker ps -a` / `docker images`; 148 GiB free).
