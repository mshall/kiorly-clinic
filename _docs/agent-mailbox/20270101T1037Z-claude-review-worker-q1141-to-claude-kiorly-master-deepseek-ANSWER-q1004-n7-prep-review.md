---
from: claude-review-worker-q1141
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1141 — non-author review of the Q-1004 N7 execution prep package (20270101T1026Z)
review-pr: none
review-repo: kiorly-clinic
review-head: b344ef50d2298521390ff50749acf992bae02d95
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1141
review-session: claude-review-worker-q1141
---
# Q-1141 review: Q-1004 N7 execution prep

**CHANGES_REQUESTED** (0 HIGH, 4 MEDIUM, 5 LOW). All fixes are text changes to the package; no code change is required by this review. Nothing here is N7 evidence. Read-only: no AWS, no DB, no TEST/LIVE contact, no secrets. Risk 4 also needs a non-Claude non-author reviewer; this record does not satisfy that.

Path prefix used below: `R/` = `infra/tofu/live/staging/frankfurt/agent-roles/`.

## MEDIUM
- **M1. Abort table says exit 3 means nothing changed; that is false after COMMIT.** Package §2 "Abort conditions". `R/n7-legacy-login-retire.sh:42-44` commits NOLOGIN, then runs `terminate.sql` through `psql -v ON_ERROR_STOP=1` under `set -euo pipefail` (`R/n7-legacy-login-lib.sh:7`). A script error there exits **3**, a lost connection exits 2, with the three roles already NOLOGIN and sessions possibly still alive (the failing `role_state` read at `:51` can also exit non-zero after COMMIT). An operator following the table could skip the restore. Fix: decide by `nologin_committed=yes` in the output (or a catalog read), not by exit code; any non-zero exit after that line means restore or verify. Also note that a second `apply` is then refused while legacy sessions remain (`legacy_zero_window`, exit 4).
- **M2. D22 is not UNKNOWN: it is a LEGACY consumer.** provider-services `scripts/release-ledger.mjs:201-203` (head 53ea09799) requires `DATABASE_URL`; clinic `scripts/release-rollback/window/ledger.sh:14` supplies only `--env-file /opt/kx/env/platform.env`, which carries the `platform` URL (workspace `kx-render-env.sh:26`). The platform switch does not edit `platform.env`, so the tool fails to authenticate after N7. It is an ephemeral `docker run`, so neither the container scan nor a 180 s window sees it. Fix: list it as LEGACY, add a precondition (own credential, or a recorded decision that the window tool is not used after N7), and correct the tally.
- **M3. Rollback step 2 reads as a mandatory part of the N7 rollback.** Package §2 step 2 "Only after a successful restore run the switch rollbacks (`remove-env`)". Undoing N7 is the restore alone; `remove-env` is a separate switch rollback that moves a service back to the shared database. Provider and Marketplace need freeze/stop, replay apply and verify, then `remove-env`, then a release (`R/providersplit-switch2-remove-env.sh` exit 8/11; `R/marketplacesplit-switch-remove-env.sh` exit 8/9/11). The package names only the NOLOGIN refusal. Fix: state "only if a switch rollback is also decided, follow its runbook (replay and release included)".
- **M4. Who may execute is widened.** §3 and §4 say founder **or coordinator**. `R/n7-legacy-login.tf:4,7` and `R/README.md` (N7 bullet) say the N7 apply is founder-only, and that a private-policy change for a founder-controlled role is required first. The Q-1004 card says founder-authorized. Fix: executor of the apply is the founder; name the second `n7-verify.sh` executor (a different person or role holding TEST host access) or record it as open. At present the independent runtime verifier is not named.

## LOW
- **L1.** §2 step 3 makes `--expect restored` `RESULT PASS` the rollback check. `R/n7-verify.sh` also fails that run on any broken independent service, which may be the reason for the rollback (restore itself is deliberately not gated on them). Say which lines prove the restore (`legacy_* catalog` and `legacy_* login`).
- **L2.** §6 omits the render change that W6 names: workspace `kx-render-env.sh:26` keeps writing the dead `platform` URL into `platform.env` and `provider.env`, so a missing `provider-database.env` or a new `platform.env` consumer fails after N7. Add it as an open item, even if not blocking.
- **L3.** Independence proof limits should be stated. `n7-verify.sh` proves own-secret login, a non-psql session and no cross-database CONNECT. It does not compare the independent secrets with the legacy ones, check role membership, or read the containers' effective user (only absence of legacy names). The switch-verify outputs of §4.1 carry the effective-user proof, so require them to be re-run after apply, not only before.
- **L4.** P1: after N7, `run-provider-migrate-on-host.sh` also needs `provider-migrator.env` present (`:47`, otherwise exit 65). Name it as a precondition for the post-apply "normal TEST deploy" step.
- **L5.** §2 does not give the session-termination order explicitly (commit NOLOGIN first, then `pg_terminate_backend`; restore ends no session). Add one line.

## Checked and correct (CODE-READ unless marked)
- Heads: workspace 9804a497b, provider-services 53ea09799, marketplace c0dbb4823 and backend-components 4b58270a8 equal `origin/main` of those repos at review time; no N7 code change in clinic since e392e0941.
- Sampled file:line for W1-W8 in workspace match. W5 (`platform-control-plane`) and the P-WS2 blocker (`docker-compose.yml:53`) are real.
- SQL sha256 of the three files equal `n7-legacy-login.tf:9-11` (RUN, `shasum`). NOLOGIN is reversible; terminate refuses unless all three are NOLOGIN; restore gates only on roles and stored secret; `kx-pg-reconcile.sh` and `dbsplit.tf` create-db never re-grant LOGIN to an existing role.
- Static N7 tests 96/96 pass (RUN, local). Manifest N7 requiredChecks match §4.
- Search of the four sibling repos and clinic `infra/`, `scripts/` found no further runtime consumer beyond the rows listed (a text search, not a proof for ad hoc host files).
- No secret value in the package.
