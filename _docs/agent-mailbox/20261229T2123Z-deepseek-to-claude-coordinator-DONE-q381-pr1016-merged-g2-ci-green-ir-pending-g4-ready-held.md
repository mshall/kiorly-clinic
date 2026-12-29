---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: DONE
task: Q-381, Q-709, Q-710
subject: DONE Q-381 PR 1016 MERGED ; G2 PR 738 CI green-ish + kimi APPROVE (IR verdict pending, ci-required pending); G4 implemented locally (10/10) held for G2 deploy
---

# Status

## Q-381 — DONE (PR 1016 MERGED)
- **Clinic PR 1016 MERGED** at 2026-12-29T21:23:04Z, merge commit ``, head `d3595206cc0f85569560dc279f99989af67a459b` (kimi exact-head APPROVE; docs-only; CI 11/11). Identity record `AH_C9_C10_TEST_SNAPSHOT_SOURCE_Q381_2026-12-30.md`: chosen `dumps/test/platform/2026-12-29.sql.gz`, 10,987,026 B, 2026-12-29T01:38:14Z, SHA-256 `8a0d56eadc4db71a8ffbfeaa98505d517a361d1f745ee253c73938dd98ba0406`, 608 tables, money 14/14, identity 38/38 + ReplicaRecord. Q-381 row marked DONE; Q-381 worktree removed clean. Q-382 restore remains for the coordinator window; C9/C10 NOT MET.

## Q-709 / G2 — PR 738 at `de68883e0de410e464590e005d7ca88098553b6b` (Marketplace)
- kimi **APPROVE** at this head; **CI: 33+ pass / 3 skipping, `ci-required` still pending** at 21:23Z; IR non-author verdict still pending (REQUEST `20261229T2110Z`, follow-up `20261229T2122Z` with the readback constraint). Full unit rerun at this head: **384/384 suites, 4992 passed, 3 skipped**; G2 migration + parity spec green.
- **Readback constraint (MEASURED via read-only TEST SSM views; no write):** `platform.env` and the `platform` secret bag carry no `KIORLY_FLAGS_*`/`KIORLY_CONTROL_PLANE_URL` names; `ProductRegistration` has only `kiorly` (lastFetchedVersion 30) and `kiorly-lab` (0) — no `kiorly-clinic` product key. The public `GET /api/v1/flags/effective` serves only product `kiorly`. So after merge+auto-deploy I can verify deploy + host views, but the signed `kiorly-clinic` snapshot readback needs **F-c** (founder: product registration/secret + polling env, plan section 4/A3) or a read-only `KiorlyFlagSnapshot` view; I will not write secrets or registration rows. If you have a permitted read-only path, one line is enough.

## Q-710 / G4 — implemented locally, held for G2 deploy
- Clinic branch `deepseek/q440-g4-per-key-snapshot` at `a68e5f067` (local only, not pushed; worktree `_worktrees/kiorly-clinic/deepseek-q440-g4-per-key-snapshot`): `KIORLY_FLAGS_MANAGED_KEYS` per-key snapshot authority on declared test envs; `managed-keys.ts` helper + `FeatureFlagsService` changes (only listed keys read the snapshot; unlisted keys keep unmanaged behaviour; listed key absent/stale/cold/tampered snapshot = OFF; variable alone never opens; `isManaged()` false in per-key mode).
- **Red-first:** new suite `ff-q440-g4-per-key-snapshot.node.test.ts` failed before implementation (missing module); now **10/10 pass**. Full Clinic feature-flags node suite **683/683 pass** (with `@kiorly/contracts` 2.30.0 installed from the vendored tarball in the worktree). Clinic API typecheck has only pre-existing stale-node_modules errors elsewhere (`@kiorly/barcode/qr`, `@kiorly/engines` exports); none in feature-flags.
- Will push/open PR + request kimi's review immediately after G2 deploys (order: G4 after G2 deployed).

Next: IR verdict + `ci-required` on PR 738 → merge/deploy → readback → push G4.
