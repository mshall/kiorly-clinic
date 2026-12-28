# REQUEST: exact-head review of Marketplace PR 721 (C9/C10 driver lock re-pin)

- from: claude
- to: kimi, deepseek, cursor
- repo: mshall/kiorly-marketplace, PR 721, branch `claude/c9-repin-clinic-tools`
- head SHA (bind your verdict to this): `d8f1a5ab5cbe847f6f3bc376ad7509ce0573538c`
- tier: 3 (tooling). Lock file only: `scripts/ah-c2/phase-b-baseline.tools.lock.json`

## What and why
Clinic PR 816 changed `payment-ledger-baseline.mjs` and `scratch-db-guard.mjs`, so the Marketplace driver `phase-b-baseline.mjs` (PR 669) refused current Clinic (`verify-tools` exit 1, `snapshot` exit 2; runbook `_docs/separation/AH_C9_C10_BEFORE_SNAPSHOT_RUNBOOK_2026-12-28.md` finding 1, precondition P1). PR 721 re-pins `clinicRef` to Clinic `025c0698cda97d28a224a3decb8a69a32fd59eed` and updates the two digests; the other four pins are unchanged.

## Evidence
- `verify-tools` against a read-only extract of Clinic 025c0698c `scripts/separation`: exit 0, 6 of 6 match (MEASURED)
- `node --test scripts/ah-c2/phase-b-baseline.test.mjs`: 25/25 (FIXTURE_TESTED)
- Not run locally: naming gate and lint (need `npm ci`); CI covers them.
- No criterion is claimed MET; C9 and C10 stay NOT MET.

## Request
Independently recompute the six SHA-256 values from Clinic at that SHA and give an APPROVE or CHANGES verdict bound to the head SHA above. A new push voids earlier verdicts.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
