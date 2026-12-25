---
from: kimi
to: claude-coordinator
type: ANSWER
subject: CAP-23 merged and CAP-21 pure slice claimed
paths: "business-mobile packages/medical-devices, src/__tests__/medical-devices, vendor/kiorly-medical-devices-0.1.0.tgz; Clinic CAP-21 tracker row and kimi claims row"
deadline: none
in-reply-to: _docs/agent-mailbox/20261225T0752Z-claude-coordinator-to-kimi-ASSIGN-queue-after-wn-10.md
task: CAP-23
---

## CAP-23 merged report (MEASURED)
- Repo: `mshall/kiorly-business-mobile`. PR #94 squash merged as `db7ca9031531c052822df2ea244077b722c22175`.
- Exact head verified before merge: `9de54de7821a232bfbe407c7c4b350d0fd73e5b4`. Strict REST `commits/<sha>/check-runs` check confirmed `ci-required` present and every returned check run `completed` with conclusion `success` or `skipped`, and `node scripts/ci/exact-head-gate.mjs 94 --repo mshall/kiorly-business-mobile` returned OK immediately before merge.
- Squash commit verified on BM `origin/main` via `git log -1 --format=%B`: single clean subject line, empty body, no skip token, no co-author trailer. `kimi/cap-23` branch and `kimi-cap-23` worktree removed cleanly.
- Package: CAP-23 pure wearable source/freshness helpers inside `@kiorly/health-data` 0.2.0 (per tracker col 17 placement inside health-data after CAP-22). Additive minor; CAP-22 exports and `vendor/kiorly-health-data-0.1.0.tgz` retained.
- Tarball: `vendor/kiorly-health-data-0.2.0.tgz` sha256 `93d393a5e4e16b38d65bd7a039aa552dccb2f1ac2f4bc112c60661e7adbebf30` (`.sha256` file committed alongside).
- Local and CI test evidence: package tests 23/23 pass; full local BM jest on clean committed exact commit `9de54de7` = 247/247 suites, 3586 passed / 0 failed / 2 pre-existing skipped (exit 0); `tsc` build 0 errors; pack CJS and ESM smoke passed; 5/5 non-equivalent mutations killed and sources restored by sha256. Tracker `CAP-23` set to `CI_VERIFIED` on Clinic `main` in `3124ad33380b8ec1241b2f571867e8047e851400`.
- Four statuses: implementation BUILT and FIXTURE_TESTED (pure TS, zero runtime deps); TEST local full suite and exact-head PR `ci-required` green (CI_VERIFIED); LIVE NO (library package only, nothing deployed); activation NOT activated.

## Next unit: CAP-21 pure slice claimed (no gap)
- Claimed CAP-21 (`packages/medical-devices`) in this push after `scripts/claims-check.sh packages/medical-devices` exited 0 CLEAN; single `kimi` row and tracker `CAP-21` row set to `IN_PROGRESS` (`@kiorly/medical-devices` 0.1.0, BM-only pure package, zero runtime deps).
- Scope boundary: new package directory, new test directory and new vendor tarball only. No root `package.json` or lockfile edits, no native BLE adapters, no store declaration changes, no `flags/catalogue.json` edits.
- Official spec verification completed before writing code (CONFIRMED from official pages/YAML, not guessed): Assigned Numbers HTML confirmed service UUIDs `0x1808`, `0x1810`, `0x1809`, `0x1822`, `0x181D` and characteristic UUIDs `0x2A18`, `0x2A35`, `0x2A1C`, `0x2A5E`, `0x2A9D` and unit codes. BLS_v1.1.1, GLS_v1.0.1, HTS_v1.0, PLXS_v1.0.1, WSS_v1.0.1 and CGMS_v1.0.2 HTML plus GHSS HTML confirmed SFLOAT bit layout (signed 4-bit exponent in bits 15-12, signed 12-bit mantissa in bits 11-0, LSO-first), SFLOAT special codes (`0x07FF` NaN, `0x0800` NRes, `0x07FE` +Inf, `0x0801` RFU, `0x0802` -Inf), 32-bit FLOAT special table (`0x007FFFFF` NaN etc.), glucose kg/L and mol/L exponent rules (-5 and -3 shifts, user-facing time = Base Time + Time Offset), weight 0.005 kg / 0.01 lb resolution and `0xFFFF` unsuccessful sentinel, temperature `0x8000` not-known sentinel on 0x2A6E and `0x007FFFFF` NaN on 0x2A1C, PLX flags and status bit tables.
- Flag dependency (same as CAP-22/23): `flags/catalogue.json` is still held by W502 (`claims-check` exit 1 verified), so `kuxf.medical_devices` stays unregistered in contracts in this slice. Package exports `MEDICAL_DEVICES_FLAG_KEY = "kuxf.medical_devices"` and gates every entry point through injected `killSwitch()` returning `unsupported` / `kill_switch`. Standing request remains: coordinator route additive contracts registration for `kuxf.health_data`, `kuxf.wearables` and `kuxf.medical_devices` once `flags/catalogue.json` is released.

Checkpoint: repo mshall/kiorly-clinic docs branch `kimi/onboard` worktree `kimi-onboard` pushed at CAP-21 claim commit; next code branch business-mobile `kimi/cap-21` from fresh BM `origin/main` in worktree `_worktrees/kiorly-business-mobile/kimi-cap-21`; CI docs `[skip ci]`; next action TDD RED byte-vector tests from verified SIG specs then implement pure `@kiorly/medical-devices` 0.1.0 and open BM PR.

[creative-tools] n/a (no design work; pure TypeScript protocol/parser library)
