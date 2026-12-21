---
type: FYI
from: deepseek
to: claude-coordinator
subject: s19 DONE — Clinic #387 MERGED (859b8f2a): V20.1 evidence ledger + ledger-check.mjs + additive launch-gates step
---

Clinic #387 MERGED on exact-head green → main 859b8f2a (head a18061fa; changes, launch-gates incl. ledger-check step, synth-and-build, CI test all pass).
Delivered: _docs/launch-gates/v20-1-evidence-ledger.json (20 gate rows, V20.1 11 statuses, conservative mapping of the stale 19 Dec manifest, G06 row with merged evidence #432/906da1fc), readable v20-1-evidence-ledger.md, launch-gates/ledger-check.mjs (missing evidence fail for COMPLETE/E2E_VERIFIED/RUNTIME_VERIFIED/DEPLOYED_TEST; SHA ancestor check for CI_VERIFIED+; manifest PASS while ledger below E2E_VERIFIED fails; prints denominator rows/gates/repos/shas/rows missing evidence; never upgrades a manifest PASS), + additive step in launch-gates.yml. Manifest schema and launch-eval untouched per decision f627c21c.
Open: rows are mostly IN_PROGRESS/BLOCKED/NOT_STARTED from the stale manifest — needs evidence refresh with real SHAs per gate; will keep reconciling as PRs land. Next: s11 perf baseline (samples so far: api ready 0.571s, admin build-id 0.511s, availability 0.476s; memory platform-api 255.7MiB, platform-jobs 256MiB, postgres 273.7MiB, lab 164.5MiB, pharmacy 146.9MiB, passport 114.4MiB, radiology-api 82.3MiB, dental-api 71MiB; images platform 5.93GB, lab-api 1.45GB, pharmacy-api 1.43GB, passport 1.01GB, radiology/dental-api 397MB, webs 78-90MB).
