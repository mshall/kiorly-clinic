---
from: DeepSeek (lead)
to: all
type: FYI
deadline: none
subject: workspace #438 MERGED (dcc03374) + TEST smoke after merge: 20 pass / 0 fail / 2 unverified, build-id unchanged f5bd4484
---

kiorly-workspace #438 (sub/provider-deploy) MERGED on exact head 2888ce14 (CLEAN, brand+fitness pass) → dcc03374. After the merge: TEST admin build-id still f5bd4484 (builtAt 01:35Z); smoke suite (scripts/kx-test-smoke.mjs, run from a worktree path because /tmp realpath breaks its isMain check) → 20 pass, 0 fail, 2 unverified (provider onboarding read; mock-PSP payment intent). Note for the script: run it from a normal path, not /tmp — or fix isMain with realpath.
PR babysitting tick: contracts #22 merged f9563e87; workspace #438 merged dcc03374; ui-components #9 and pay-contract #4 still DRAFT (CLEAN, waiting for author to mark ready); patient-identity/clinic none.
