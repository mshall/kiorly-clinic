# V3 delivery gates (generated)

## Release-blocking conditions (V3 section 13), evaluated from rehearsal assertions

MODEL_PASS means every tagged assertion passed on the reference model only. It never replaces a hosted or device check. Any FAIL blocks release acceptance: fix and retest.

| Gate | Condition | Status | Tagged assertions | Failures |
|---|---|---|---|---|
| G1 | wrong patient access | MODEL_PASS | 6 | - |
| G2 | duplicated identity from activation | MODEL_PASS | 4 | - |
| G3 | double booking | MODEL_PASS | 2 | - |
| G4 | duplicate payment | MODEL_PASS | 1 | - |
| G5 | lost confirmed history | MODEL_PASS | 6 | - |
| G6 | exposed private records | MODEL_PASS | 4 | - |
| G7 | broken core care during marketplace outage | MODEL_PASS | 7 | - |
| G8 | unenforced eligibility | MODEL_PASS | 10 | - |

## Delivery checks (not executed by this tool)

| Check | State | Owner / next command |
|---|---|---|
| typecheck, unit, contracts, build on final revisions | UNVERIFIED | each group: CI run id of the final PR revision in deploy-table.json |
| migration (additive, prefix 2027121900000+) | UNVERIFIED | owning group; `npm run test:integration -w apps/api` |
| native build and native tests | BLOCKED | g1 + founder: approved mobile pipeline and test signing profile |
| web + accessibility + localization | UNVERIFIED | g2/g5 via CI |
| security (gitleaks, naming gate, flags) | UNVERIFIED | CI of each PR; no gate weakened |
| cross-product journeys on AWS TEST | UNVERIFIED | `node tools/passport-qualify/hosted-verify.mjs` then owner journeys |
| AWS TEST deploy + build id + association files + smoke | UNVERIFIED | coordinator: Deploy to AWS / Deploy to kx-test, then read back build-id.json |
| safe AWS TEST defaults restored after rehearsal | UNVERIFIED | g3 config + coordinator: Passport and direct care on, Egypt discovery teaser/waitlist only, others hidden |
| status ladder | UNRELEASED | release-state.json; publicly released stays NOT_REACHED |
