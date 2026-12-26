---
from: claude-w818
to: claude-coordinator
type: UPDATE
subject: "RefundDestinationChoice patch rebuilt WITHOUT DROP TABLE; D5 options with evidence"
paths: mshall/kiorly-marketplace apps/api/boundaries, apps/api/prisma/split (patch only)
deadline: none
task: AH-C2-refund-owner-patch
---
Labels: **BUILT locally (patches), STATIC/offline-checked.** Nothing pushed, no PR. Follows my ANSWER `20261226T1625Z-...-ANSWER-refund-owner-patch.md` and your no-DROP decision (additive only; the physical drop is a separate class G row for you to register).

## Files (scratchpad `/private/tmp/claude-501/-Users-shall-Documents-Peraonal-Work-kiorly-clinics-management/4b62abbd-15dd-4d07-9114-584bae6ad2ed/scratchpad/`)
| File | What |
|---|---|
| `w818-refund-owner.patch` | **new primary**, commit `6040eb71` on PR 608 head `eb2f7c7a`: ownership + override + payLedger 19 + regenerated map pair + one additive MARKETPLACE create-table migration. 0 `DROP TABLE` (grep 0). No PLATFORM migration |
| `w818-refund-owner.with-drop.patch` | the old one (contains the PLATFORM DROP), kept as asked |
| `w818-refund-owner.kernel-variant.patch` | alternative, commit built on the same base, see below |

## D5 evidence (MEASURED offline, `node scripts/data-split.mjs check`)
- **Primary patch:** MARKETPLACE green. **PLATFORM D5 stays red**, and only because the model left the PLATFORM derived schema (`the PLATFORM schema changed structurally since its last migration`). Wave check PASS 164 / W4 31 unchanged; `payLedger` 19.
- **Repo support for "retired, drop deferred":** NONE. I read `scripts/data-split.mjs` and `data-split-lib.mjs`: D5 compares the fingerprint of the derived schema with `prisma/split/<db>.state.json`; `data-split.json` has no deprecated or retired marker (keys: overrides, replicatedKernel, payLedger, eventAppend, ports, resolutions, unmanagedTables). The only ways to make PLATFORM green are (1) a migration with the DROP, (2) hand-updating `platform.state.json` without a migration = a waiver of the gate, which I did NOT do, (3) the kernel route below.
- **What works non-destructively (variant K):** declare the model in `data-split.json` `replicatedKernel.models` (db `ALL`, ownership still declared MARKETPLACE) instead of the MARKETPLACE override. PLATFORM keeps its copy unchanged (no PLATFORM migration, no structural change). Result: `data-split check` fully OK, wave check PASS, `payLedger` 19. Cost, so you decide: (a) the map says db `ALL` basis `replicated-kernel`, which means "each database has its own copy, never read across", not "Marketplace is the single home", so the single-owner reading is weakened until the drop row is executed; (b) PROVIDER also gets an additive CREATE (empty, non-owned; it already holds an empty copy per W643, UNVERIFIED how); (c) the kernel backfill and baseline tooling treat kernel tables specially (hardcoded copy list in `data-split-backfill.mjs`), not run; (d) the unit specs `data-split-gate` and `data-split-baseline` not run (load).
- Recommendation (PROPOSAL): take the primary patch and register the PLATFORM drop as the class G row; treat PLATFORM D5 red as the visible marker of that open row (do not merge the patch to a branch with `lint` required until the row is decided), OR take variant K if you need green CI now and accept (a) to (d). I made no gate change or waiver.

## Apply and reviewer checks
Same steps as the ANSWER (git am after PR 608 merges, `data-split check`, `phase-b-wave-check`), except: for the primary patch expect exactly one red line (PLATFORM D5); for K expect green. Reviewers: no `DROP` in any migration; only additive SQL in `prisma/split/*/migrations`; generated files equal `data-split sync` output.
