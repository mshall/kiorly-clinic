# V3 PR, merge and deployment table (generated from deploy-table.json)

A row is DEPLOYED_TEST only with a workflow run and the build id read back from the TEST host. MERGED means merged only. AWS deployment never proves an updated native app.

| Group | Repo | PR | Merge SHA | Workflow run | Deployed build id | Verified by | Label |
|---|---|---|---|---|---|---|---|
| g1 | kiorly-marketplace | #352 | 61b7f9f0ebbe05a4c59adacfcdd10c172184a1ca | Deploy to kx-test 50378190703 (main CI 50371434734 success) | e6616794e393ca5ff666e30e4f237ce9f2b4a5b6 | mobile size baseline only; contained in deployed build (git ancestry), build-id.json and health read back 2026-12-18/19; no API behaviour change | DEPLOYED_TEST |
| g3 | kiorly-marketplace | #353 | bfb37c7c389f6a30961d4264e615fde79f2d7d01 | Deploy to kx-test 50378190703 (main CI 50371434734 success) | e6616794e393ca5ff666e30e4f237ce9f2b4a5b6 | contained in deployed build; hosted probes V3H01,V3H04 (auth enforced); flag-on journey UNVERIFIED | DEPLOYED_TEST |
| g5 | kiorly-marketplace | #354 | 2f74e3dffa3ad7130435856135319b45630444d1 | Deploy to kx-test 50378190703 (main CI 50371434734 success) | e6616794e393ca5ff666e30e4f237ce9f2b4a5b6 | contained in deployed build; hosted probe V3H04; flag-on view UNVERIFIED | DEPLOYED_TEST |
| g2 | kiorly-marketplace | #355 | 8ada23d1d112c90eb8b1956d6994266173ff46e7 | Deploy to kx-test 50378190703 (main CI 50371434734 success) | e6616794e393ca5ff666e30e4f237ce9f2b4a5b6 | contained in deployed build; hosted probe V3H04; flag-on journey UNVERIFIED | DEPLOYED_TEST |
| g4 | kiorly-marketplace | #365 | d3167503171bc302514429138c2145830e52cdb6 | Deploy to kx-test 50378190703 (main CI 50371434734 success) | e6616794e393ca5ff666e30e4f237ce9f2b4a5b6 | contained in deployed build; main CI of d3167503 failed (growth-w8a2-schema migration prefix), fixed by #378; hosted probe V3H05 shows KX_PASSPORT_V3_G4_LINKS OFF at runtime | DEPLOYED_TEST |
| g5 | kiorly-marketplace | #376 | d05c24aa0abf7e4f8e6dd41e7205a7bdfb2c49c8 | Deploy to kx-test 50378190703 (main CI 50371434734 success) | e6616794e393ca5ff666e30e4f237ce9f2b4a5b6 | logo assets (founder order), contained in deployed build | DEPLOYED_TEST |
| g4 | kiorly-marketplace | #378 | e6616794e393ca5ff666e30e4f237ce9f2b4a5b6 | Deploy to kx-test 50378190703 (main CI 50371434734 success) | e6616794e393ca5ff666e30e4f237ce9f2b4a5b6 | unique migration prefix for the g4 migration; this is the deployed build; build-id.json == merge SHA, health ready 200 | DEPLOYED_TEST |
| g6 | kiorly-clinic | #330 | c8221b4a229e7b8f1241bc7dcd08fe770d3dee24 |  |  | docs and tooling only, [skip ci], no deploy needed | MERGED |
| g1 | kiorly-clinic | #329 | ea827f9f4b7fbf43d434767e0b81b5672b1cbb9b |  |  | docs only, [skip ci], no deploy needed | MERGED |
| g5 | kiorly-clinic | #331 | 1054a599dab060aa98973dcf6a25f8b24ed655b3 |  |  | docs only, [skip ci], no deploy needed | MERGED |
| logos | kiorly-clinic | #340 | 8fc03a17cda0c5d8754dd8c46827d683a3fc0bc8 | Deploy to AWS (web) 50352753418 success | 3ffea9103915b8ae39a9f8bddbfb34e998be5ef9 | Deploy to AWS web run read back; clinics.test build-id.json == 3ffea910 (probe V3H03) | DEPLOYED_TEST |
| g6 | kiorly-clinic | #350 | 2f944524b760957307c605726fcd22372d77db25 |  |  | docs and tooling only, [skip ci], PR CI run 50391204199 success, no deploy needed | MERGED |
