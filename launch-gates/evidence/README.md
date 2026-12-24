# launch-gates/evidence

- `facts.json`: read-only observations written by `node launch-gates/tools/collect-facts.mjs` (repo heads, fingerprints, contract and runtime versions, PR and CI observations, deploy-path audit). Never hand-edited.
- `<GATE>.json` (for example `G09.json`): a real drill or test result record. None exist yet. A record is accepted only when it validates (`tools/derive.mjs` checks the shape), names the candidate SHAs, and carries `kind: REAL_TEST`, an environment, timestamps, test counts and an artifact link. Fixture or mock results never lift a gate.

A gate status is never typed by hand: `tools/derive.mjs` reads `facts.json` plus these records, derives the registry and the manifest, and `launch-eval.mjs` re-checks the manifest.
