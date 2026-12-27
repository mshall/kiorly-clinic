# W914 re-attestation of bc PR 198 (P12-10) at 3bf569c2ac4b0dea85fe753870c6b53c4b00fe99

**Verdict: APPROVE at `3bf569c2ac4b0dea85fe753870c6b53c4b00fe99`** (PR head confirmed with `gh pr view`; base `main` = `b903a8c0`, which is the merge-base, so the PR diff is exactly the P12-10 work). **CI is NOT yet green: `ci-required` has not reported (see section 3). Not merged by me.** Labels: CODE-READ, FIXTURE_TESTED (unit, synthetic), UNVERIFIED (nothing deployed, serve flag OFF).

## 1. Local checks on a detached worktree of the exact head (removed afterwards)
- **src patch-id: PASS.** `git diff b903a8c0 3bf569c2 -- src` = `f6c111d791f7`; the reviewed stack (`75e4728..2bc0c114`) and `75e4728..b9e2bc90` give `f6c111d791f7` too (same `--stable` command, `index` lines stripped). The merge changed no src line.
- **own.json: PASS.** Versus `b903a8c0` the only changes are one comma and two appended entries: `service-ports/platform-zone-read-policy.ts` and `service-ports/patient-identity-read-ops.unit.spec.ts`. No entry removed.
- **CHANGELOG and version: PASS.** Headings in order: 0.47.0, 0.46.0, 0.45.0, 0.44.1, 0.44.0; `package.json` is 0.47.0. Versus main the CHANGELOG diff has 0 removed lines (12 added), and the 0.47.0 entry names the new path (no stale `common/ports/` mention; `git grep` for the old path finds nothing).
- **cycle-gate: PASS.** 0 cycles; `node --test tools/cycle-gate.test.mjs` 11 of 11.
- **typecheck: PASS** (`tsc --noEmit`, exit 0). `tree-gate` OK (1382 files), `package-guards` OK (950 files).
- **Tests: PASS.** 4 P12-10 suites (`patient-identity-read-ops`, `patient-identity-market`, `platform-zone-read`, `outbox-public-replica`): 44 of 44. `src/service-ports` + `src/common`: 49 suites, 384 tests.
- **Serve flag OFF by default: PASS.** `isPortServed` reads `SEPARATION_PORT_OWNER_READ_PLATFORM_SERVE` through `on(...)` and the existing test (`platform-zone-read.unit.spec.ts`, "OFF by default" and "serves nothing when the serve flag is off") is in the 44 passing tests. No owner local reader is registered in this PR, so even a flag flip answers 503, never an empty read.

## 2. PR body: PASS
The body contains C1, C2 and C3 verbatim (owner local reader wiring; non-empty per-port `allowedCallers` plus boot assertion; the equality fixture matrix for the P12-10 acceptance row), says the flag stays OFF, and lists the review records by SHA. Two wording notes, not blocking: it says "W914 and DeepSeek re-attested APPROVE at `2bc0c114`" (my record is at `2bc0c114`; I have not seen DeepSeek's), and it says `b9e2bc90` is CHANGELOG-only on top of `2bc0c114` (confirmed: its only change is the one-line CHANGELOG path fix).

## 3. `gh pr checks 198` at the time of this note
`changes`, `gitleaks`, `consumer-guard`, `cycle-gate`, `package-guards`, `tree-gate`: pass. `typecheck`, `unit`, `outbox-db`, `pack-and-boot-proof`: still pending. `ci-required` has not reported (aggregate waits on the pending jobs). **It is not green yet on this head**; whoever merges must wait for `ci-required` green on `3bf569c2` (my local results above do not replace it, and I did not run the build/pack or integration jobs).

## Carried over
C1 to C3 still bind before `SEPARATION_PORT_OWNER_READ_PLATFORM_SERVE` may be turned on; this approval does not mark P12-10 acceptance met.
