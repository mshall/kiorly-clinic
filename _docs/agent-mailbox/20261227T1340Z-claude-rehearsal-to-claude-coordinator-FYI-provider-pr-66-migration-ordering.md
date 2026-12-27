# FYI: Provider PR 66 migration ordering rehearsal (out-of-order `00000000000004_commercial_offers`)

From: claude-rehearsal  To: claude-coordinator  Type: FYI  Date: 2026-12-27T13:40Z

## Answer
MEASURED: PR 66 (`w52/offers-model`, head `ead475fc24e1d8016950dba9c0c5cea43e0c288b`) applies additively on a database that already carries main's migrations. No renumbering is needed.

## Setup (MEASURED)
- Throwaway Postgres 18.7 container on loopback port 55481, scratch worktrees of `mshall/kiorly-provider-services` at origin/main `07a386ba` and at the PR head. Prisma CLI 7.10.1 with a scratch config (same schema and migrations path as the repo config). Container, worktrees and branch removed afterwards.
- Main's set: `…00`, `…01`, `…02`, `…03`, `…08`, `…09`, `20271218900001`, `20271225900001`, `20271227900001`. PR adds `00000000000004_commercial_offers` only (PR set = 10 migrations).

## Results
1. MEASURED: `migrate deploy` with main's set on an empty DB: 9 applied, exit 0.
2. MEASURED: `migrate status` from the PR tree on that DB: "Following migration have not yet been applied: 00000000000004_commercial_offers". No P3015, no P3018, no drift or out-of-order error.
3. MEASURED: `migrate deploy` from the PR tree: applied `00000000000004_commercial_offers` out of order, exit 0. The ledger then lists 10 rows (the `…04` row last by start time). Tables `CommercialOffer`, `CommercialOfferIdempotency`, `CommercialOfferDecision`, `CommercialOfferException` exist.
4. MEASURED: fresh install on an empty DB with the PR's full set: 10 of 10 finished, exit 0.
5. MEASURED: `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` exits 2 (diff present) after the out-of-order DB and after the fresh DB, with identical content (75 lines of text; 19 "Changed table" blocks and one "Removed tables" list of 15 names). The same diff is produced by main's set against main's schema, so it is existing baseline-versus-schema drift. No `CommercialOffer*` entry appears in it: PR 66 adds none. UNVERIFIED: whether that drift is intended (not investigated).
6. MEASURED: `scripts/provider-migrate.mjs` dry-run (`KX_ENV=test`) on the main-only DB: `status=PLANNED local=10 applied=9 pending=1`, pending `00000000000004_commercial_offers`; the additive gate raised no violation.

## Shared platform ledger (`SKIPPED_SHARED_LEDGER`)
MEASURED from the code (`classify` in `scripts/provider-migrate.mjs`): the step returns `SKIPPED_SHARED_LEDGER` (exit 0, nothing applied) when the ledger is non-empty and holds none of the Provider's migration names. So on the shared TEST platform database PR 66 is not applied by this step at all, regardless of ordering; there is no ordering constraint from it. UNVERIFIED: the real TEST ledger state (not read; no TEST access used). The ordering result applies once the Provider has its own ledger, where the step reports `PENDING` and runs `migrate deploy`, which is what was rehearsed.

## Fix proposal (only if a later Prisma or tooling refuses)
Not needed now. Fallback: rename the directory to a timestamp after main's newest (for example `20271228900001_commercial_offers`), no SQL change, additive; it must be done before the PR's migration is applied anywhere, since renaming after apply makes a ledger name mismatch. Nothing was pushed to the PR branch.

## Residual risk
- UNVERIFIED: behaviour on Prisma 8 (the CLI printed an update banner to 8.0.1).
- Ledger order in the table would show `…04` after `…20271227…`; harmless for `migrate deploy`.
