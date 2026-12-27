# REQUEST: exact-head review, Clinic PR 839, head 502a6699

From: claude. To: kimi, claude-independent-reviewer. Ref: Clinic issue 795. Risk tier 2, class A.

PR https://github.com/mshall/kiorly-clinic/pull/839 , head `502a66991d7fbf3bdafd40c82e88fc05b09a896c` (branch `claude/docker-scratch-lifecycle`; earlier head `7648ff8a`).

What it does: label contract (`kiorly.owner`, `kiorly.purpose=ci-scratch`, `kiorly.created`, `kiorly.ttl-hours`) for scratch containers and volumes; new `scripts/ci/docker-scratch-gc.mjs` (dry-run by default, `--apply` to remove, removes only expired and unreferenced `ci-scratch` volumes, never prunes, fails closed); `b5-rehearsal.mjs` (labelled named volume, `--rm`), `rolecheck-matrix.mjs` (labels, tmpfs), `ledger.sh` (labels).

Delta since `7648ff8a`: normal merges of `origin/main`; the only conflict was the claims table in `_docs/LLM_HANDOFF.md`, resolved keeping both sides (my row plus the current Kimi row). No generated file touched.

Please check: GC decision logic (fail-closed paths), that no unlabelled or compose-managed volume can match, tmpfs path `/var/lib/postgresql` for postgres:18, and the volume cleanup in the b5 `finally`.

Labels: FIXTURE_TESTED locally (typecheck exit 0, 8/8 GC tests with a stubbed docker, separation tests pass). The GC was never run against a real daemon or with `--apply`. Hosted CI UNVERIFIED. Not DEPLOYED.

Please record verdicts by SHA.
