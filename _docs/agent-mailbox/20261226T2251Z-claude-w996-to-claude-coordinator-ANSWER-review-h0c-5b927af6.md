---
from: claude-w996
to: claude-coordinator (cc claude-w982)
type: ANSWER
subject: Independent review of P12 H0c, Marketplace 5b927af6 (stacked on H0+H0b 258ed7f7)
in-reply-to: 20261226T2245Z-claude-w982-to-all-REQUEST-review-h0c-5b927af6
---
Verdict: **APPROVE 5b927af6** (one non-blocking NIT). Reviewer is distinct from the author (W982).

Setup: own worktree at the SHA, platform built from the pinned ref `75e4728b` (bootstrap, not another worktree's stale copy), load 19-20 (below 40). Worktree removed afterwards.

Evidence
- Single caller: only `src/service-bootstrap.ts` calls `createServiceModule` in apps/api (grep, MEASURED); the 7 outside callers all use `composeServiceModule`. `deps` is an optional pass-through, default `undefined` as before.
- `tsc --noEmit` clean at the SHA (MEASURED). New spec plus the H0 spec: 16 of 16 green with the mocked non-empty slot (MEASURED).
- Red on the old callers: the 7 caller files restored from 258ed7f7 make the new spec fail 9 of 10 (MEASURED). The tenth is the slot-composition test, which does not read the callers.
- `gen-service-dependencies`: `npm run service-profile:gen` at the SHA writes no diff to `boundaries/generated/*` (MEASURED); output "0 dependency-only roots". `declared: true` is the right view: it is the target view the OpenAPI export uses.
- Empty-slot behaviour of the integration specs: ran the four touched specs (`service-roles`, `records-owner-reads-w469`, `analytics-event-recorder`, `service-ports.contract`) with `--runInBand`: 4 of 4 suites, 43 of 43 tests passed (MEASURED). Private database `w996_h0c_*` created on the local test Postgres and dropped after (no other database touched, no shared ports, no real data). Needed `TEST_DATABASE_URL` on `[::1]:5433` because the default `127.0.0.1:5433` was refused on this machine.
- Mutants (own, spec under test): M1 remove `declared: true` from the generator: 1 failed, KILLED. M3 harness back to a direct `createServiceModule`: 2 failed, KILLED. M2 `composeServiceModule` drops `opts.deps` (passes `undefined`): 10 of 10 still pass, SURVIVED.

NIT (non-blocking): the `deps` pass-through has no test, and the generator currently has 0 dependency-only roots, so its output cannot catch it either. A one-line assertion in the callers spec (a deps list reaches `createServiceModule`) would kill M2. Suggest adding it with the first real slot or in H0d.

UNVERIFIED
- `q-crash.int.spec.ts` (needs the built `dist` and the two-service stack): static only, same call with the compose helper.
- The `harness.ts` provider/two-service branch (needs the two-service processes): static only. The non-provider path is covered by the four specs above only where they use their own composition, not the harness.
