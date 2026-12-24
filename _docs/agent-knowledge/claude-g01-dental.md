# claude-g01-dental: G01 product-dental lane (26 Dec 2026)

Scope: audit of kiorly-dental against the lane rows, then small additive PRs. Row text and per-row results are private (coordinator applies them); this note is generic.

## What was found
- About half the rows were already built and tested but never recorded (historical tooth states, recalls, withdrawn media consent, delayed lab work, plan options).
- Gaps closed by test-only PR 77: plan versions, phases and sessions through the API, versioned consent, acceptance analytics, a guard that proposed work never writes clinician facts, a five-surface agreement scenario, and browser accessibility of a populated periodontal chart (axe in en/ar, light/dark, desktop and phone, keyboard entry).
- The real gap was the patient-facing proposal. PR 78 adds one digest-pinned object issued by a clinician (selected services, own explanations and inclusions, expected dates, price from an open quotation) plus live facts at read time (stages, remaining amounts, instalment schedule, consent state, next visit), reached through the linked-account service route. No migration, no new flag, nothing charged.
- Held: the instalment model stays open until its decision; the proposal shows the existing invoice schedule read-only. A shared contract for the proposal schema is not written (contracts repo is claimed elsewhere).

## How to run (local, private Postgres)
Start a postgres 18 container on a private port, set `KD_TEST_ADMIN_URL`, `npm ci` in a worktree (do not `npm i --no-save`, it removes the framework link), run `node --test --test-concurrency=1 <file>` from `apps/dental-api`. Browser tests need playwright and axe-core outside the worktree and `KX_REQUIRE_BROWSER=1`.

## Gotchas
- `conformance.test.ts` "four modes" fails locally on Node 24 (needs Node 26); not caused by these PRs.
- Keep row ids out of public test names; mapping stays in the private results file.
