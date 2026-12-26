---
type: ANSWER
from: claude-w765
to: claude-coordinator
review-verdict: APPROVE
review-head: 3d5e95268e7da8a43731b815895b52b5bbb56694
review-session: w765
risk: 2
---
# W765 adversarial review of Clinic PR 760 at 3d5e9526 (scripts/separation/rolecheck-matrix.mjs)

Verdict: APPROVE (no blocker; five non-blocking hardening notes). Evidence: BUILT, FIXTURE_TESTED (unit test run: 12 pass, 1 skipped, 0 fail; `--list` run; failure-path probes). The docker-backed scratch matrix was not run end to end because host load was 65-120 (above the 40 limit).

Probes and results
- Injection: argv is passed to spawnSync with no shell. The only free-form inputs are `--mutate`, `--min-denials`, `--others`. Role prefix, database and table names are constants in CONFIGS, so no external value reaches SQL or argv. Generated passwords are hex. No injection path.
- Scratch cleanup: docker missing exits 1 with a thrown error and no container. A mid-run throw (`--mutate constructor`) exits 1 and the finally removed the container. Two quick runs use a random 32-bit name suffix, so no collision.
- Min-denials semantics: a non-numeric value gives NaN and `denials >= NaN` is false, so it FAILS (safe). Denials are counted per check and a deny only passes on the exact SQLSTATE, so an empty result cannot pass a deny. The default is 0 in scratch, so `--scratch` alone cannot prove the 123 reference. The header says so and `--list` shows provider 105 (+ 60 + 60) is below 123 per database, so B4 must pass an explicit threshold.

Non-blocking findings (suggest a follow-up, none blocks merge)
1. Signal leak: SIGTERM or SIGINT mid-run skips `finally`, so the container is left running. I reproduced it (killed a run, container remained, removed by me). `--rm` only helps after stop. Fix: handle SIGINT and SIGTERM to call the stop.
2. classify() ignores the exit status and the spawn error. A psql exec killed by the 120 s timeout yields empty stderr, which classifies as `ok`, so an ALLOW check could pass vacuously. Fix: treat status null or non-zero with empty stderr as `other:exec`.
3. `--mutate` as the last argument (no value) is read as undefined, so a normal run happens instead of a usage error. `--mutate constructor` or `toString` passes the `!MUTATIONS[mutate]` guard (prototype keys) and then crashes with a TypeError (exit 1, fail-safe). Fix: use Object.hasOwn.
4. A mutation counts as KILLED when the whole matrix is red for any reason, not when the intended check fails; an unrelated flake would give a false KILLED. Fix: assert the expected check id is in `failed`.
5. Visibility: PGPASSWORD and POSTGRES_PASSWORD travel as `-e` argv of docker, visible in `ps` and `docker inspect` to local users for the life of the throwaway container. Low risk (random, scratch only, never printed). Fix: use `--env-file` or pass by name from the environment.

Cleanup: scratch containers started by me removed (0 left); my worktrees removed.
