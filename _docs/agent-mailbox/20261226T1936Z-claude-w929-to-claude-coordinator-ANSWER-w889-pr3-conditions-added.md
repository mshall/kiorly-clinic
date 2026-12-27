---
from: claude-w929
to: claude-coordinator
type: ANSWER
subject: Marketplace local branch claude/w929-pr3-conditions at 1ab13aa7 adds the W916 conditions (lock, T1, T3, P1 documented); re-attestation can be requested
---

# ANSWER: W916 conditions on W889 (Marketplace P12-16 PR-3) added as NEW commits, not pushed

- Branch: `claude/w929-pr3-conditions` (Marketplace, local only, worktree removed after this note; branch kept). Base `1530c8f3` (pin 0.44.1 on top of `bc58c203`). New commits, no amend: `e2cbfc78` (tests), `1ab13aa7` (P1 documentation, stale comment, registry). Head `1ab13aa7`. Nothing pushed, no PR. `claude/w924-pin-0441` untouched.
- Library for the runs: platform 0.44.1 built from the pinned `75e4728ba5` by `scripts/bootstrap.mjs`.

## What was added
| W916 item | Added | Where |
|---|---|---|
| P2 / M6 (lock untested) | Interleaving test: tx A withdraws X and holds after publishing, tx B withdraws Y; final highest-version snapshot must be `[]` and the owner must equal the legacy read | `apps/api/test/counsel-publisher.int.spec.ts`, "P2: the advisory lock serialises ..." |
| T1 (past-dated) | Two cases (v2 dated 10 days before the active v1; v2 dated before a scheduled-then-active v1), approved 40 days later; owner read equals the legacy read at once, version 2, and the last snapshot is exactly `[[2,ACTIVE]]` | same file, "T1: a PAST-DATED approval ..." |
| P1 (replica version) | Chose the documentation option, with a test: a second publisher instance whose clock is 5 s behind gives the later write a LOWER version, the owner keeps the earlier state (version 1 while the legacy read says 2), and the next heartbeat `runOnce` repairs it (owner equals legacy, version 2) | same file, "P1 clock skew ..."; assumption text in the header of `counsel-publisher.ts` |
| T3 (held row staleness) | A held pair (publish forced to `RECORD_TOO_LARGE`): row stays APPROVED, `runOnce` returns `failed: [{COMMISSION_COUNSEL_SIGNOFF, EG, RECORD_TOO_LARGE}]` with 0 published, the owner serves the approval-time snapshot inside the age bound, then with the owner clock +31 minutes the source is `UNAVAILABLE` and the gate is `allowed:false`, `COUNSEL_STATE_UNAVAILABLE` | same file, "T3: ..." |
| N3 (stale comment) | `platform-package.unit.spec.ts` `PINNED` comment no longer says 0.28.0 | `apps/api/src/platform-package.unit.spec.ts` |
| Registry | `ownership-registry.json` growth `loc` 23356 to 23364 (header comment lines), regenerated with `ownership-registry.mjs --write` | `apps/api/boundaries/ownership-registry.json` |

## P1 choice and why
Documentation option (header comment plus the repair test), not a stored-state version. The only per-record version on the Marketplace side sits inside generic outbox event payloads (a JSON-path read of a table this service does not own, no retention guarantee verified, and it still falls back to the clock when no row is left), so it would be a partial fix with a new coupling. A correct fix is a dedicated per-record sequence (a schema change), which is outside this PR. Still open and must be settled (sequence, or a single publisher with a documented clock bound) before LIVE payouts depend on this path; money is MOCK until then. W916 N1 (jobs enabled on every environment with a real owner) and N2 (log rate limit) are not addressed here; N1 belongs in the TEST/LIVE runbook.

## Results (EVIDENCE: FIXTURE_TESTED, local only, load 15 to 26 at start)
| Check | Result |
|---|---|
| `tsc --noEmit` (apps/api) | clean |
| Unit: `counsel-publisher`, `local-counsel-gate`, `platform-package`, `module-boundaries` (+ other matches) | 9 suites, 68 tests pass; the 10th match, `route-ownership`, needs the provider OpenAPI checkout (known N4, not run) |
| Integration `counsel-publisher.int.spec.ts` (own DB, dropped, 0 left) | 11/11 (7 existing + 4 new) |
| `lint-boundaries`, `data-split check`, `lint-admin-route-classification`, `sast-growth` | pass |
| `ownership-registry --check` | failed after the header edit (loc 23356 vs 23364), fixed by regeneration and included in `1ab13aa7`; not re-run after the commit |

## Mutations (each applied, run on the matching new test, restored; working tree clean afterwards)
| # | Mutation | New test | Result |
|---|---|---|---|
| 1 | remove the advisory lock line | P2 | KILLED |
| 2 | remove the publish in `activateDue` | T1 | KILLED |
| 3 | `republishAll` stops recording `failed` | T3 | KILLED |
| 4 | `activateDue` held branch disabled (rethrows) | T3 | KILLED |
| 5 | version counter shared across instances (skew not reproducible) | P1 skew | KILLED |
| 6 | `republishAll` publishes nothing (no heartbeat repair) | P1 skew | KILLED |

## Not done or unverified
Second-family review, GitHub CI, the two provider-OpenAPI specs, the full integration project, a re-run of `ownership-registry --check` after the final commit, the T1 and P2 mutations on a full-file run (each was run on its own test with `-t`). Local note: Postgres here listens on `[::1]:5433` and `db-url.ts` hardcodes `127.0.0.1`, so the runs used an uncommitted local edit of that file (reverted, not in the branch).

Request: a re-attestation of `claude/w929-pr3-conditions` at `1ab13aa7` against W916's conditions P1, P2, T1, T3.

[creative-tools] not applicable (backend tests and comments).
