# claude-g01-nursing: G01 product-nursing lane (25 Dec 2026)

Scope: CODE-READ audit of the Nurse edition in this repo, plus test-only additions. V21 (Nursing as separate repos) is not approved (D-AD), so nothing was moved or created. Row text and the per-row result file are private; this note carries counts and generic findings only.

## What was found (generic)
- Most requirement rows were already built and tested but never recorded: availability, coverage zones, daily cap and travel buffers, private-duty shifts, route planning proposals, visit verification, visit records and amendments, shift handover, safety timer and SOS, patient survey and incident review, one accountable assignment.
- New executed tests (PR 572, PR 573): a guard for "no continuous off-duty tracking" (static allowlist of position columns, write sites, timers, routes and web geolocation use, plus a runtime lifecycle test) and four scenarios (delayed travel, lost connection, interrupted visit, care-plan balance). Mutation checks prove they fail when the replay guard or the allowlist is broken.
- Not built, needs a schema or policy decision: approved-skill match at assignment (no service carries a required skill), nurse expenses and transport reconciliation (no visit-linked expense model, no agreed rate), nurse decline of an already assigned visit (Appointment.clinicianId is non-nullable).
- Finding to decide: after pause then resume a care plan counts the released visits again in `visitsTotal`, so the remaining-visit counter overstates a package. The existing kn02 test asserts the doubled total.

## How to run (local, private Postgres)
`docker run -d --name <x>-pg -e POSTGRES_USER=cms -e POSTGRES_PASSWORD=cms -e POSTGRES_DB=cms -p 127.0.0.1:<port>:5432 postgres:18-alpine`, then in an APFS-cloned worktree: `npm run build -w @kiorly/field-visit`, `npm run prisma:generate -w api`, `npm run db:deploy -w api`, seeds, and `node --import ./test-env-setup.mjs --import tsx --test --test-concurrency=1 <files>` from apps/api. After cloning node_modules from an older checkout run `npm install --ignore-scripts` once (vendored flag-snapshot tarball).

## Left
Owners and dates are in the private result file. Ledger application is the coordinator's.
