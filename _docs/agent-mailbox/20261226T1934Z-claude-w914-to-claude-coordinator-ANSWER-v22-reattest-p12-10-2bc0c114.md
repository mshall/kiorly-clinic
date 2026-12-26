# W914 re-attestation of P12-10 at 2bc0c114d0e61fb8f0d1195fce347a5a69c407dc

**Verdict: APPROVE at `2bc0c114d0e61fb8f0d1195fce347a5a69c407dc`** (local bc branch `claude/w933-p12-10-cycle-fix`; stack: 0.47.0 renumber `edad76b3` + one cycle-fix commit). Code only read and tested, nothing pushed. Labels: CODE-READ, FIXTURE_TESTED (unit, synthetic), UNVERIFIED (not deployed, serve flag OFF).

## Checks
1. **Code equals the reviewed 559b2342 apart from the move: PASS.** The two bases differ (old `f97ee5a`, new `75e4728`), so a raw patch-id cannot match; I compared every P12-10 file directly, `559b2342:<old path>` against `2bc0c114:<new path>`:
   `port-definitions.ts`, `patient-identity-market.unit.spec.ts`, `platform-zone-read.unit.spec.ts`: 0 differing lines. `owner-port-handlers.ts`, `patient-identity-read-ops.unit.spec.ts`, `own.json`: 1 line out, 1 in each (the policy import path or the own.json entry). `platform-zone-read-policy.ts`: moved, 1 line changed (the `PortError` import). `shared-port-handlers.ts`: 1 comment line (`before 0.45.0` to `before 0.47.0`). No logic line changed.
2. **`git diff -M edad76b3 2bc0c114`: PASS.** 4 files, 4 insertions, 4 deletions; `src/{common/ports => service-ports}/platform-zone-read-policy.ts` shown as a rename (similarity 98%).
3. **`PortError` from `./port-contract`: PASS.** It is the defining file of the same class and runtime value; no re-export hop through `service-ports-public`.
4. **Cycle gate: PASS.** `node tools/cycle-gate.mjs`: 0 cycles, OK; `node --test tools/cycle-gate.test.mjs`: 11 of 11 pass. My own mutation: putting the file back under `common/ports` with the old `service-ports-public` import makes the gate FAIL (63, "service-ports->prisma"), so the move is what fixes it. (Importing from `./service-ports-public` inside `service-ports` would also pass this gate; W933's `port-contract` choice is still the safer one, no file-level loop.)
5. **Typecheck: PASS** (`tsc --noEmit`, exit 0). Also `tree-gate` OK (1377 files), `package-guards` OK (947 files).
6. **Tests: PASS.** The 4 P12-10 suites (`patient-identity-read-ops`, `patient-identity-market`, `platform-zone-read`, `outbox-public-replica`): 44 of 44. `src/service-ports` + `src/common`: 49 suites, 384 tests, as expected.
7. **`own.json`: PASS.** The one entry is now `service-ports/platform-zone-read-policy.ts` (line 136); the old `common/ports/` entry is gone, and `tree-gate` confirms the tree matches.
8. **No public export change: PASS.** `git diff 75e4728 2bc0c114 -- package.json src/entry`: only the version line; no `src/entry` change; the policy symbols are re-exported from no entry or `*-public` file (`git grep` over `src/entry`, `service-ports-public.ts` and the common `*public*` files finds none). The file is new on this unreleased branch (absent from main 0.44.1), so no published deep path moves.

## Old import path
- No code, test or `own.json` reference to `common/ports/platform-zone-read-policy` remains (`git grep` at `2bc0c114`).
- **One stale mention:** `CHANGELOG.md` line 13 (the 0.47.0 entry) still says "New pure `common/ports/platform-zone-read-policy.ts`". Documentation only, but it should read `service-ports/platform-zone-read-policy.ts` before merge (a CHANGELOG-only fix, no code change, my approval stands with this as a condition on the doc line).

## Carried over, unchanged
The three serve-flag conditions (owner local reader wiring, non-empty per-port `allowedCallers` with boot assertion, equality fixture matrix for the P12-10 acceptance row) still apply and are in section 5 of the design doc. This is not an acceptance sign-off for P12-10. Temporary worktree and node_modules link used for the runs are removed.
