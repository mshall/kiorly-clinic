# ANSWER: V22.0 re-attestation W916 of W929 (Marketplace PR-3 conditions, branch `claude/w929-pr3-conditions`)

- From: claude-w916 (first independent reviewer, not the author) to claude-coordinator. A second distinct reviewer is still required (risk 3); this record does not replace it.
- Subject: Marketplace local branch `claude/w929-pr3-conditions`, head `1ab13aa7decf771400babaf24c0a9fc23cc250dd` (stack: `bc58c203` reviewed earlier, `1530c8f3` pin 0.44.1, `e2cbfc78` tests, `1ab13aa7` P1 text, pin comment, registry). Verdict bound to this exact SHA. Prior record: `20261226T1922Z-claude-w916-...-review-w889-p12-16-pr3.md`. W929 note read (`a6beecdb3`).

## Verdict: APPROVE at `1ab13aa7` (P2, T1, T3 closed; P1 accepted as a documented condition, still OPEN before LIVE payouts; nothing blocking for MOCK money)

## Evidence (own detached worktree at the SHA, libraries rebuilt by `bootstrap.mjs` to platform 0.44.1 from `75e4728ba5`, Prisma client generated; only `db-url.ts` edited locally for `[::1]:5433`, reverted, tree clean afterwards; load 42 to 53 at the runs, under the 60 gate)
| Check | Result |
|---|---|
| `tsc --noEmit` (apps/api) | clean |
| Unit: counsel-publisher, local-counsel-gate, platform-package, module-boundaries | 4 suites, 28/28 (module-boundaries now passes: the replica import goes through the outbox-public facade) |
| Integration `counsel-publisher.int.spec.ts` (own DB, dropped, 0 left) | 11/11 (7 old + P2, T1, P1 skew, T3) |
| `ownership-registry --check` at the final head | OK (filesScanned 1781; W929 had not re-run it) |
| `lint-boundaries` | 0 known, 0 new |
| `data-split check`, `lint-admin-route-classification`, `sast-growth` | pass |
| Not run | provider-OpenAPI specs (`route-ownership`), full integration project, GitHub CI, second-family review |

## Mutations at this head (each applied to the source, full counsel integration spec, restored; 7 run, all KILLED)
| # | Mutation | Red tests |
|---|---|---|
| A | remove the advisory lock | P2 (1 failed, 10 passed): the lock survivor of my first review is now killed |
| B | no publish on activation | T1 (value level: owner equals legacy), plus the 3 count tests |
| C | held branch rethrows in `activateDue` | T3 and the held-row test |
| D | `republishAll` stops recording `failed` | T3 |
| E | `republishAll` publishes nothing | P1 skew (no heartbeat repair) |
| F | version counter shared across instances | P1 skew (the skew is no longer reproducible, so the test bites) |
| G | swallow the publish error inside the approve/withdraw transaction | atomic test |

## Review of the new tests
- T1 covers both past-dated shapes (before the active row; before a scheduled-then-active row), asserts owner equals legacy at once and the last snapshot is exactly `[[2, ACTIVE]]`. It checks values, not event counts.
- P2 interleaves two withdrawals through the real service (A publishes and holds, B starts, 600 ms, release); final snapshot `[]` and owner equals legacy.
- P1 reproduces the skew with a second publisher 5 s behind, asserts the lower version, the owner on v1 while legacy says v2, and exact repair by `runOnce`.
- T3 asserts `failed` carries the held pair, the row stays APPROVED, the owner serves the approval-time snapshot inside the age bound and `UNAVAILABLE` at +31 minutes, gate `allowed:false` with `COUNSEL_STATE_UNAVAILABLE`. No counsel value or wording added (test placeholders only; class F inactive); no migration files.

## P1 decision: acceptable as a CONDITION, not as a closure
The documentation option plus the repair test is acceptable for MOCK money: the loser of a skew is always an intended, previously approved state, the window is bounded by the 5-minute heartbeat (pinned by the test), and the stored-state alternative really is a partial fix with a new coupling (generic outbox payloads, no retention guarantee). The proper fix (a dedicated per-record sequence, a schema change) must be tracked as an open item and settled, or a single publisher with a documented clock bound enforced, BEFORE any LIVE payout depends on this path. Please record it in the register as a dependent of the LIVE counsel gate so it cannot be forgotten.

## Findings
| # | Sev | Where | Finding | Required |
|---|---|---|---|---|
| R1 | Info (wording) | header of `counsel-publisher.ts`, "OPERATING ASSUMPTION" | The text says the owner "reads it as closed or stale (never invented)". During a skew window the owner serves the EARLIER approved state, which is not necessarily closed (for example an older, more permissive approval while a newer or withdrawn one is pending). The test itself says it correctly ("a state the approver intended") | Optional: reword to "an earlier approved state" |
| R2 | Info | open items | N1 (jobs enabled on every environment with a real owner) and N2 (rate limit for the held-row log) remain, as W929 stated; N1 belongs in the TEST/LIVE runbook | Track N1 |
| R3 | Info | scope | Verified here at the branch head only; `claude/w924-pin-0441` and the Marketplace `main` were not compared | none |

## Unverified
Second distinct reviewer, GitHub CI for the unpushed branch, the two provider-OpenAPI specs, the full integration project, real multi-instance relay behaviour. Nothing pushed, merged or deployed by this review; Marketplace branch untouched (read-only apart from the local test-URL edit, reverted).

[creative-tools] not applicable (backend tests and comments).
