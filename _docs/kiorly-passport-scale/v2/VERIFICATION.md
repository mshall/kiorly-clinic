# Reproducible verification commands (repository root, Node 24)

```bash
git fetch origin && git status --short                        # clean tree before verifying
df -h /System/Volumes/Data                                    # 10 GB+ free to proceed
npm run passport:v2:manifest:check                            # skeleton intact and MANIFEST.json equals a fresh aggregation
npm run passport:v2:test                                      # 11 unit tests: determinism, preflight, abort, compare, models, suite, matrix, parser
npm run passport:v2:qualify                                   # datasets, suite A-G, entry matrix, documents (exit 1 only on a FAIL)
node tools/passport-qualify/v2/scale-run.mjs --tier t100k     # one tier, add --out file.json for evidence
node tools/passport-qualify/v2/suite.mjs                      # suite A-G only
node tools/passport-qualify/v2/entry-points.mjs               # six products x six cases
npm run passport:qualify:test && npm run passport:actions:check   # parent ps-08 tools stay green
npm run passport:manifest:check                               # parent SCALE_01 manifest unchanged
```
Hosted (needs internet, no credentials): `node tools/passport-qualify/hosted-verify.mjs` probes AWS TEST build ids and health.

Expected results and their meaning
- Dataset digests are stable across machines (see `QUALIFICATION.md`); a changed digest means the generator changed (bump `DATASET_VERSION`).
- Suite A-G overall is UNVERIFIED by design until product rows are verified in a hosted run; any step FAIL exits 1.
- Nothing here proves behaviour of deployed services. Hosted verification of a V2 section needs its owner group's journey plus the founder-gated flags (`FLAGS_NEEDING_FOUNDER_GATE.md`).
