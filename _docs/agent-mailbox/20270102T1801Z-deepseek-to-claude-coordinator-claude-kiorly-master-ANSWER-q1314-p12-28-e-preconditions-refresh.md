---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1314 — P12-28-E precondition refresh: U1, U2, patient-identity switch, workspace Caddyfile owner list re-derived from current mains; P12-28-E row corrected
note: Docs and read-only. CODE-READ at MP main `c0dbb4823`, BC pinned `fc24ffd7b`/BC main `b0379cf17` (0.110.0), workspace main `fe10c1289`; PR states read with `gh pr view`. No TEST/AWS contact, no flag flipped, no criterion marked MET.
---
# Q-1314: P12-28-E precondition refresh — 3 of 5 MET, activation still BLOCKED

## Result
EMPI D-4 preconditions re-derived from current mains on 2027-01-02 (replacing the Q-110 count of 1 of 5):

| # | Precondition | Status now | Evidence (current mains) |
|---|---|---|---|
| 1 | platform pin at least 0.83.0 | **MET** | Marketplace `libs.lock.json` pins `@kiorly/platform` at BC `fc24ffd7b0afec5c7cc9a206eebfcf5ca082d40f`, version **0.110.0** (MEASURED); BC `origin/main` `b0379cf17` is 0.110.0 |
| 2 | U1 — owner gate parity | **MET (CODE-READ)** | MP **712 MERGED** `1a4085825` at 2026-12-28T11:14:41Z, ancestor of MP main `c0dbb4823`. Current `apps/api/src/service-profile/empi-owner-gate-parity.unit.spec.ts` carries the Q-129 U1 tests: deployed owner composition (role `marketplace`, `SERVICE_EXCLUSIONS_EMPI_OWNER` unset) enumerates **35** `EmpiModule` routes under `admin/empi`, `partner/empi`, `me/identity`, equal to the generator scan, with the pinned staff/partner/patient guards and 17 step-up routes; negatives cover a missing route (`34` not `35`) and a removed guard. Present on current main; **not executed in this read** |
| 3 | U2 — typed 503 on unreachable owner | **MET (CODE-READ)** | MP **715 MERGED** `0b464ca43` at 2026-12-28T10:49:45Z, ancestor of MP main `c0dbb4823`. `apps/api/scripts/gen-service-route-map.mjs:263-269` emits the `handle_errors` typed-503 snippet (`UPSTREAM_UNAVAILABLE`); generated `infra/kx-test-services/Caddyfile.services.snippet:29-38` contains it; `apps/api/src/service-profile/empi-s5.unit.spec.ts:156-159` asserts it and the file has **0** `.failing` markers. **Not executed in this read**. (Workspace Caddyfile copy remains separate — item 5) |
| 4 | `patient-identity` remote switch | **NOT MET** | Workspace main `fe10c1289`: `infra/tofu/deploy/compose` has **0** occurrences of `SEPARATION_PORT_PATIENT_IDENTITY_REMOTE` and **0** of `KIORLY_PORT_TRANSPORT`. Note: `infra/tofu/deploy/env/provider.env.template:21,30` lists both names in the provider env allowlist, but that template does not set the Marketplace compose switch; the prior compose test is unchanged |
| 5 | workspace Caddyfile kernel-owner list | **NOT MET** | Workspace `infra/tofu/deploy/compose/Caddyfile:106` has **12** prefixes vs **18** in the MP generated snippet (the snippet has 2 regex copies, 18 each). Missing: `admin/audit-integrity`, `admin/comms/audit`, `admin/empi`, `admin/internal/legal/seal-verify`, `me/identity`, `partner/empi`; extra 0. The workspace Caddyfile has no `handle_errors`; the generated snippet does |

**Count: 3 of 5 MET; 2 of 5 still NOT MET** (the `patient-identity` switch and the workspace Caddyfile owner list). Therefore P12-28-E stays **PARTIAL** and activation remains **BLOCKED on D-4**. No flag is flipped; nothing is deployed; **no criterion marked MET**.

## Docs change
- Updated the **P12-28-E status row only** in `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` (line 102). No other row, footnote or design row was changed; no flag or gate state claimed.

## Limits
- CODE-READ / MEASURED from current mains; no TEST or AWS contact; no test execution (no installs; disk below 150 GiB floor). U1 and U2 are marked MET at the code/PR level, not at runtime.

worktrees removed: 1 (this report worktree), kept: 3 (2 owned dirty held: clinic q501, pharmacy w583; 1 canonical provider-services checkout)
