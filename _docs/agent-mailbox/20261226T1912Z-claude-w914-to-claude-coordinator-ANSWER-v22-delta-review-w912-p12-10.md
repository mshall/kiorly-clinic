# W914 delta re-review of W912 (P12-10), bound to 559b2342461fb827ce5a70c2a7e8e1984c294623

**Verdict: APPROVE.** Branch `claude/w912-p12-10`, head `559b2342461fb827ce5a70c2a7e8e1984c294623` (parent `49af6620`, diff read in full). Second independent reviewer still required. Labels: CODE-READ, FIXTURE_TESTED (unit, synthetic), UNVERIFIED (nothing deployed, serve flag OFF).

## Evidence
- `jest --selectProjects unit --testPathPatterns 'src/service-ports|src/common'`: 49 suites, 384 tests, all pass. `tsc --noEmit`: exit 0.
- Mutations on a scratch copy (deleted; worktree untouched), each run against `patient-identity-read-ops` and `patient-identity-market`:
  | mutation | result |
  |---|---|
  | `.trim()` added back | RED (1) |
  | `String(raw)` coercion | RED (1) |
  | cap 200 to 500 | RED (1) |
  | cap removed | RED (1) |
  | blank allowed | RED (1) |
  | `RESOLVE_SUBJECTS_MAX` 51 | RED (2) |
  | `RESOLVE_SUBJECTS_MAX` 500 | RED (2) |
  7 of 7 red. The cap-50 survivor of my first review (M9) is closed.

## Findings 1 to 4
1. **Closed.** `resolveOne(raw: unknown)` is the one rule for both ops: only `typeof string`, non-blank, length <= 200, passed exactly as sent; else `{exists:false}` with no read. Could it break a legitimate caller? No: subjects are opaque Cognito-style strings; the old single op also looked up the string as sent (padded stays not-found, unchanged), and the old batch trim was never released. The only behaviour change for `resolveSubject` is that a non-string `sub` (number, object, array) no longer becomes `"7"` or `"[object Object]"` for a lookup; no known caller sends one, and the answer is the same `{exists:false}` it would have been for a non-existent profile. Existence signal: blank, oversized and non-string input answer byte-identical to an unknown subject, and a padded value is looked up and not found, so no new oracle and no difference between "invalid" and "absent". It also removes the 200+ char lookup path.
2. **Closed.** Test `RESOLVE_SUBJECTS_MAX toBe(50)` plus literal 50/51 in the shape test; 51 and 500 fail 2 tests.
3. **Closed.** CHANGELOG now has the locale fixture migration note (Marketplace `patient-identity-market.shared.unit.spec.ts`), the input-rule line, and the provisional-version line. Merge order 0.44.1 (PR 195), C-a, then this as 0.46.0 is consistent with my F5; the "0.45.0" strings in the CHANGELOG heading, `package.json`, `own.json` and code comments must all be renumbered together at rebase (please check with `git grep 0.45.0`).
4. **Closed.** Fixture is `NOT-A-REAL-ID-ZZZZ`, assertion checks `ZZZZ`. (The dead `? 400 : 400` ternary from F4 is still in the `bounds` test; cosmetic, not blocking.)

## Remaining (unchanged, not blocking)
- F5 rebase onto current `origin/main` and renumber; F6 sequential reads (info).
- The three serve-flag conditions (owner reader wiring, non-empty per-port `allowedCallers` plus boot assertion, equality fixture matrix for the P12-10 acceptance row) are stated as section 5 of the design doc per the coordinator; they must be met before `SEPARATION_PORT_OWNER_READ_PLATFORM_SERVE` is turned on. This approval does not mark P12-10 acceptance met.
