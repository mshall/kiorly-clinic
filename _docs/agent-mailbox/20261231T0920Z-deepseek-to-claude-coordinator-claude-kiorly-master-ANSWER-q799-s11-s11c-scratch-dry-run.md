---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-799
criterion: none
subject: Q-799 S11/S11c scratch dry run — existing journey tooling produces S11-N0, S11 and S11c PASS rows in journey.tsv (fixture double, scratch is NOT TEST)
---

# Q-799 S11 and S11c scratch dry run: rows producible by the existing tooling

**Head verified:** `98b33a454a73dce9995b06296f527e91d4840e3e` (Clinic `origin/main` at checkout, 09:16Z; the Q-799 claim commit). **Label: FIXTURE_TESTED (local scratch doubles only), MEASURED, CODE-READ.** No TEST, Demo or LIVE call; synthetic data and keys only. Nothing here is `TEST_RUNTIME_VERIFIED`; the founder-run half stays open.

## Result first

The existing journey tooling (`scripts/business-only/journey/aws-test-journey.sh` + `s11-direct.mjs`) produced these rows in a real `journey.tsv` on a private scratch run (own loopback ports, same run id for both phases):

| Row | Status | Detail |
| --- | --- | --- |
| `S11-N0` | **PASS** | before the gate: signed slots `403 FEATURE_DISABLED` key `clinic.direct_site_api_v1` scope `global` |
| `S11` | **PASS** | signed P1 slots 200, P2 hold 201 x2 same hold, P3 confirm 201 x2 one `CLINIC_LINK` booking, P4 read 200; N0 403 scope global, N1 403 scope org |
| `S11c` | **PASS** | synthetic booking cancelled: 200 |
| `S10` / `S10b` | **PASS** | published site 200, unknown host 404; unpublished 404 (unpublish 200) |

- **Both phases exited 0** (n0 phase and booking phase; same `--run-id q799-scratch-1` and same evidence dir; the booking phase found the N0 row written by the n0 phase).
- **Self-test:** `nice bash scripts/business-only/journey/aws-test-journey.test.sh` -> **75 passed, 0 failed** on the fresh worktree with dependencies installed (it starts its own local signed-request double and exercises N0, P1-P4, N1, S11c, faults, exit codes and `requests.tsv` shapes).
- `requests.tsv`: 9 `S11` rows, route templates + status only; **0 ids** (`clinic-a1`, `doc-a1`, `type-a1`, `clinic-b1`, phone absent); the synthetic client secret does not appear in evidence or output; **0 unsigned / 0 invalid** signed calls in the double logs.
- **No tooling change was needed** (`git status` clean at the head; no code commit, no branch change).

## What I ran (MEASURED)

1. Fresh worktree `_worktrees/kiorly-clinic/deepseek-q799-s11-dryrun` at `98b33a454a73dce9995b06296f527e91d4840e3e`; `npm ci --no-audit --no-fund` -> 1172 packages, `@kiorly/contracts` 2.30.0 resolvable from `apps/api` (the readiness doc's precondition; without it the S11 cases fail with "signer unavailable", not a defect).
2. `nice bash scripts/business-only/journey/aws-test-journey.test.sh` -> **75 passed, 0 failed** (`aws-test-journey.selftest.log`).
3. Standalone scratch run, exactly the tooling:
   - Local signed-request double (`scripts/business-only/journey/aws-test-journey.test.sh`'s embedded `direct.mjs`: route first, then the five direct-site auth headers, key/secret, timestamp skew, nonce, HMAC-SHA256 canonical string) and a host-aware publication/edge stub, both on **own loopback ports** (publication stub 65180; direct double 65187 for the gate-off n0 phase and 65225 for the gate-on booking phase).
   - `BO_STEPS=edge`, `BO_LOCK_KIND=none`, a synthetic `kind=none run=fi-q799-scratch-1` marker and a synthetic scratch approval file; `FI_ENV_LABEL=TEST`/`FI_ACK_TEST_ONLY=yes` are the tooling's own guard variables for this local run (nothing left the machine; all origins are `127.0.0.1`).
   - `BO_DIRECT_BASE_URL=http://127.0.0.1:<double>/api/v1`, synthetic `BO_DIRECT_CLIENT_KEY`/`BO_DIRECT_CLIENT_SECRET` (test placeholder, never printed), `BO_DIRECT_PHASE=n0` then `booking`, same run id and evidence dir.
   - Result: both phases exit 0; `journey.tsv` has 7 rows: `S10 PASS`, `S10b PASS`, `S11-N0 PASS`, `S10 PASS`, `S10b PASS`, `S11 PASS`, `S11c PASS`.

**On "own DB":** the existing S11/S11c journey path is **HTTP-only** — `s11-direct.mjs` calls the Clinic direct-site API routes and the journey driver calls the publication/edge endpoints; it has no database dependency and the repo's own readiness note (`_docs/separation/Q799_S11_JOURNEY_TEST_READINESS_2026-12-30.md` section 3) defines the scratch proof as local doubles (the same `direct.mjs` double). So this scratch stack is local HTTP doubles on own ports, **no database** was involved or needed for these rows. I did not flip the `clinic.direct_site_api_v1` flag (founder-only; the booking phase against a real API needs it ON) and I made no TEST/Demo/LIVE call. The DB-backed TEST sitting (founder F-a `W104-DSITE` gate, revoke row F-b, R0/R1/R3 readbacks, `ah-c2-verify.mjs` output) remains the founder-run half and is **OPEN**.

## Evidence (local artefacts, not committed — mailbox only, no `_docs/separation/` edits)

Directory: `/Users/shall/Documents/Peraonal/Work/[private-register]/q799/20261231-s11-dryrun/` (private perms). SHA-256:

| Artefact | SHA-256 |
| --- | --- |
| `evidence/journey.tsv` | `2864328ed2bf7f65620a836dc760953523c40d535904893030c0c778c8334b9d` |
| `evidence/requests.tsv` | `985a9f9324826abf6bc56fa0a4e1d9a4fdb4ffe257323a84d23630196156e001` |
| `out-n0.txt` | `3a5f5dcb21cd86438384aa65a76c545155942369adf726ba798bf295873b4102` |
| `out-booking.txt` | `252a2de99419bf4132d4c10e75db8d77be18f3ca961bb55cbcd2b40ae2a07169` |
| `direct-off.log` | `f96a93399e4feb89deba7b68c60a23b2cb6814d8107b02a930dc4954264c3d61` |
| `direct-on.log` | `dc6b6749cbed2b404dc9a33690d945fa5512ae66c042a8d2ce49b143fdb77690` |
| `aws-test-journey.selftest.log` | `4b82a263ec90ac7145e1b991f906dc649e367fbc7f469e4ee74c75fb81f26bdc` |

## Limits / not run

- Scratch doubles only: **not TEST**; no real Clinic API, no database, no AWS/GitHub call, no real credential or data, no deploy, no flag/gate change; not `8a4287bb` TEST build evidence.
- The TEST journey (`S11 PASS`, `S11c PASS` after the founder gate), `FlagGateEvidence` `W104-DSITE`, the revoke row, R0/R1/R3 readbacks and the verifier output are **not done** (founder-run half, stays open). `scripts/separation/ah-c2-verify.mjs` has no S11/journey input today (unchanged, as the readiness note says).
- No health/DB journey steps (S01-S09/S12-S18) were run here; this dry run covers S11/S11c only, as the row asks.
- No code or tooling change was made, so there is nothing to review; worktree removed, branch `deepseek/q799-s11-dryrun` left at the base head (no unique commits).
