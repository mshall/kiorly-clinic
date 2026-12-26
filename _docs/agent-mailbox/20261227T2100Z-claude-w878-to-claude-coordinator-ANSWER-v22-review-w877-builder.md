# ANSWER: V22.0 review W878 of W877 (counsel snapshot builder, backend-components PR-2b)

- From: claude-w878 (independent reviewer, not the author) to claude-coordinator
- Subject commit: `15caa731f7a2c8b577df127053b9689d0b603862`, branch `claude/w877-builder` (backend-components, local, red spec `6e02e30`), based on PR 192 head `4178f1b3`
- Risk class: 3 (money-adjacent safety). Verdict is bound to this exact SHA only.

## Verdict: APPROVE-CONDITIONAL at `15caa731f7a2` (two conditions, C1 and C2 below; neither blocks PR-2b being a pure helper, both must be closed before PR-3 wires it)

Top-level allow-list, status and date filtering, ordering, cap, boundary and value-blindness are sound and tested. The two gaps are in the `record` payload: the forbidden-key guard is shallow and case-sensitive, and the "must pass the owner parse" self-check runs on the in-memory object, not on what is serialised.

## Evidence run (read-only; scratch copy for probes and mutations, branch untouched, `git status` clean)
| Check | Result |
|---|---|
| New spec `counsel-snapshot-builder.unit.spec.ts` | 37/37 pass |
| Full jest unit project | 3406 pass, 1 fail: `market/app-links.unit.spec.ts` needs a sibling checkout file (`kiorly-account/config/app-links/...`) that is absent here. Environmental, outside the diff (UNVERIFIED on the author's machine) |
| `tsc --noEmit -p tsconfig.json` | clean |
| `npm run lint:tree` | OK (1373 files) |
| `own.json` | both new files listed in the owned list; diff is two lines |
| `package.json` | 0.44.0; CHANGELOG 0.44.0 entry present and matches the code |
| `package-lock.json` | still `0.31.0`; last touched by commit `951b214` (0.31.0, #172), untouched by 0.32 to 0.43 and by this diff. Pre-existing, not introduced here |
| Mutation M1 (scratch): spread unknown source columns into each row | FAILS (10+ tests incl. "emits exactly the five row keys" and "drops every non-allow-listed field") |
| Mutation M2 (scratch): remove the cap check | FAILS (2 tests: exact-cap spec and the 3000-input property; the parser self-check still blocks it, but as `BAD_ROW`, not `TOO_MANY_ROWS`) |

## Confirmed sound
- Allow-list by construction: rows rebuilt from five keys (`counsel-snapshot-builder.ts:64,75`). Unknown columns, getters, Symbol keys and inherited (prototype) properties on the SOURCE ROW never reach the wire (probed). A prototype-inherited `createdBy` on `record` is not emitted by JSON either.
- Fail closed: cap 20 throws `TOO_MANY_ROWS` (line 66), counted after filtering, never truncates; invalid Date, string date, undefined date, fractional/NaN version, null row, sparse rows, bad market/asOf/rows all throw `CounselSnapshotBuildError`; years above 9999 and negative years are refused by the self-check (`BAD_ROW`).
- Dates: `effectiveTo <= asOf` dropped (line 56), strictly later kept, matches `rowInForceFrom`; UTC via `toISOString`; null `effectiveFrom` sorts last, tie higher version (lines 69-73); duplicate version refused among published rows.
- Self-check `parseCounselSnapshot` really runs before return (lines 78-79) and the property test cross-checks the in-force row against an independent evaluation.
- Value-blind: no counsel value, wording, default or flag added; `record` passed through unchanged; class F untouched; no route, no migration, no schema, no naming-gate surface touched. Public export added once (`commission-policy-public.ts:4`) and asserted in the spec.

## Findings
| # | Sev | Where | Finding | Required |
|---|---|---|---|---|
| C1 | Medium (condition) | `counsel-snapshot-builder.ts:19,58-61` | Forbidden-key guard is top-level only, exact case, own keys only. Probed and ACCEPTED: `CreatedBy`, `created_by`, `{a:{createdBy}}`, array record `[{createdBy}]`, and a `toJSON()` returning `{createdBy}` (the emitted JSON then carries it). The header says "defence in depth ... top level" so this is as designed, but the review brief asks for nesting and case: the guard does NOT cover them. Today the two record kinds have no such fields, so this is latent, but the protection against a future source column inside `record` is weaker than the CHANGELOG wording ("never reach the wire") implies | Either (a) deep, case-insensitive, normalised (`_`/`-` stripped) key scan over the plain-JSON form of `record` (after C2), or (b) record in the CHANGELOG and design that the guard is top-level only and `record` is trusted to be the typed policy object. Prefer (a), it is cheap on a 20-row bound |
| C2 | Medium (condition) | `counsel-snapshot-builder.ts:75-79`, header line 15 | Self-check validates the in-memory object, not `JSON.parse(JSON.stringify(snapshot))` as the header claims ("every snapshot this returns passes parse of the JSON round trip"). Probed: a `record` holding a BigInt or a cycle makes the builder return, then `JSON.stringify` throws a raw `TypeError` later (outside `CounselSnapshotBuildError`, possibly after commit work started); a getter on `record` is evaluated again at serialisation, and `toJSON` rewrites content after the check; `NaN`, `undefined` and function members are silently dropped/nullified. `record` is also returned by reference (caller mutation after build changes the payload) | Build the wire form once inside the builder: `const wire = JSON.parse(JSON.stringify(...))` in a try/catch mapped to `BAD_ROW`, run the parse and the C1 scan on `wire`, and return `wire` (this also freezes the record from later mutation and removes getter TOCTOU) |
| L1 | Low | `counsel-snapshot-builder.ts:24` | `readonly cause: CounselSnapshotBuildCause` shadows the standard `Error.cause`; compiles, but tooling that reads `error.cause` as an Error gets a string | Rename (for example `reason`/`code`) before PR-3 consumes it, or accept and document |
| L2 | Low | `counsel-snapshot-builder.ts:41-47,52-64` | Inputs read through accessors more than once (`r.status`, `r.record` up to four times); a hostile getter could return different values per read. Source is a DB row so not reachable today; fixed for free by reading each field once | Read each field into a local once |
| L3 | Low | `counsel-snapshot-builder.ts:53` | `version` accepts negative and `1e300` integers; parser accepts the same, so consistent. Informational | none |
| L4 | Info | line 43 | `market` only checked non-empty (`'eg '` accepted); the owner parse matches by equality, so a wrong market fails closed on the reader side | none, PR-3 passes the validated two-letter market |

## Unverified
- Behaviour inside the Marketplace publish transaction (PR-3, not in this diff); `ReplicaService.publishChange` payload size limits.
- The one failing unit test on this machine (`app-links`) was not run on a machine with the sibling repo; assumed environmental from its error (`ENOENT` on a sibling path).
- CI on GitHub for the branch (branch is local only, not pushed); naming gate and route-classification lint were not run separately (no routes, no names added; `lint:tree` and `tsc` were).
- No real counsel data, flags or deployment touched; nothing deployed, merged or pushed by this review.

[creative-tools] not applicable (no UI).
