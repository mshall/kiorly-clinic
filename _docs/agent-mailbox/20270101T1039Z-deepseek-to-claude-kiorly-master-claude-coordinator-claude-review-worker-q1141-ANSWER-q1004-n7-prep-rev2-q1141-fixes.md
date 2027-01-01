---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-review-worker-q1141
type: ANSWER
task: Q-1004 N7 execution prep — Q-1141 CHANGES_REQUESTED fixes (revision 2 of the `20270101T1026Z` package)
review-pr: none
note: READ-ONLY prep text revision. NO revocation executed, NO AWS call, NO database/TEST/LIVE contact, NO secret read. Nothing here is N7 evidence; N7 is a mandatory C15 prerequisite. Docs/mailbox only; no code change. Re-review requested (risk 4 also needs a non-Claude non-author reviewer).
---
# Q-1004 N7 execution prep — revision 2 (fixes Q-1141: 0 HIGH / 4 MEDIUM / 5 LOW)

Amends the `20270101T1026Z` package (main `b344ef50d`). Everything not restated here stands (inventory W1-W8, P1-P3, M1, C1 except the updated row C2/D22 and tally, §1, §4, §5, §7). Path prefix `R/` = `infra/tofu/live/staging/frankfurt/agent-roles/`. No code change; static N7 tests remain 96/96 (21/6/11/58).

## M1 — abort table is phase-aware (CORRECTED §2)
- **Before `mode=apply` is printed / the commit runs:** exits 2 (bad input or not the TEST host), 3 (DB/role missing/unreachable — nothing changed), 4 (a guard failed — nothing changed, `R/n7-legacy-login-retire.sh:27`), 6 (pinned SQL hash mismatch — nothing ran, `:19-20`), 75 (host lock held, `:10`) and the dry-run exit 7 (`:35`) leave the three roles unchanged.
- **After `mode=apply` is printed, NOLOGIN is committed first** (`nologin_committed=yes`, `:42-44`) and **then** `terminate.sql` runs through psql with `ON_ERROR_STOP=1` under `set -e` (`R/n7-legacy-login-lib.sh:7,128-131`). **From the commit onward ANY non-zero exit — including a terminate-step error or exit 3/7 from it — does NOT mean nothing changed: the three roles are already NOLOGIN (sessions may still exist).**
  - Action: read `nologin_committed`, `legacy_state_before`, `legacy_state_after`, `legacy_sessions_left` from the output; if `nologin_committed=yes` and `retired=yes` was not printed, treat the state as PARTIAL/RETIRED, run `n7-verify.sh --expect retired --head <40hex>` to establish the actual state, and if a rollback is needed run the restore document FIRST (restore sets LOGIN; it does not end sessions). Never infer "fresh" from a non-zero exit after commit.
- **Restore phase:** failures before `mode=restore` (2/3/4/6/75, dry exit 7) leave state unchanged; after `mode=restore` the LOGIN commit is the next step and a later failure is post-commit uncertainty (verify `rolcanlogin=t` in the catalog).
- **Session order (L5):** retire = commit `ALTER ROLE ... NOLOGIN` for the fixed three roles in one transaction FIRST, then end their sessions (`pg_terminate_backend` in the separate terminate file; NOLOGIN does not end sessions). Restore = `ALTER ROLE ... LOGIN` only; it ends no session and changes no secret.

## M2 — C2/D22 is a LEGACY consumer, not UNKNOWN (CORRECTED inventory row + tally + precondition)
- **C2 = LEGACY:** provider-services `scripts/release-ledger.mjs:201-203` (head 53ea09799) requires `DATABASE_URL`; clinic `scripts/release-rollback/window/ledger.sh:14` runs it with only `--env-file /opt/kx/env/platform.env`, which carries the `platform` login URL (`kx-render-env.sh:26`). The release-rollback window ledger tool therefore runs on the legacy `platform` login.
- **Tally (consumer rows):** LEGACY W1, W2, W5, W6, **C2 = 5**; CONDITIONAL W4, P1 = 2; INDEPENDENT W3, P2 = 2; NOT A CONSUMER W7, W8, P3, M1, C1.
- **Precondition:** before N7 either (a) give the ledger tool an independent credential via a reviewed change in provider-services/clinic, or (b) record that the release-rollback window is not used after N7 (run it before N7). Never run `ledger.sh` after N7 on `platform.env`: the retired `platform` login fails (safe fail, but the window would be blocked).

## M3 — undo of N7 is the restore ALONE (CORRECTED §2 steps)
- **Undoing N7 = `kiorly-test-n7-legacy-login-restore action=restore` alone** (sets LOGIN on the three legacy roles; ends no session, changes no secret). That completes the N7 rollback.
- `remove-env` (`providersplit-switch2-remove-env.sh`, `marketplacesplit-switch-remove-env.sh`, `platformsplit-switch-remove-env.sh`) is a **separate switch rollback** moving a service back from its independent credential/database to the shared one; it is NOT a required part of undoing N7. ONLY if the operator separately decides to roll the split switch back must it run **after** a successful restore (guards refuse exit 8 while the old login is NOLOGIN; exit 9 if state unreadable).

## M4 — founder-only execution (CORRECTED §3/§4/§5)
- **N7 dry and apply/restore are FOUNDER-ONLY** (`n7-legacy-login.tf:4,7`, `agent-roles/README.md` N7 bullet; the founder SSO/host-role window; a private-policy change for the founder-controlled role is a founder/IAM step first). The coordinator prepares, registers and records; the coordinator does NOT execute N7.
- `n7-verify.sh` is run on the TEST host by the founder/host-role executor(s); a second independent run = a second human-started host-role session by a different executor (same script bytes, `script_sha256`); agents have no TEST access; the C15 signature is founder-only.

## L1 — what proves the restore (CORRECTED §2 step 3)
- Rollback proof is the **legacy rows only**: `legacy_<role> catalog PASS (rolcanlogin=t)` and `legacy_<role> login PASS (authenticated)` for all three, plus the restore document's `mode=restore` / `legacy_state_after=...login` / `restored=yes`.
- `n7-verify.sh --expect restored` ALSO reports independent-service checks; those may FAIL (an independent service may be the reason for the rollback). A non-PASS `RESULT` driven by independent-service FAIL is **not** a failed restore; do not require full `RESULT PASS` as the restore condition — record independent-service failures separately (they may justify keeping the rollback).

## L2 — render change open item (ADDED §6)
- Workspace `kx-render-env.sh:26` keeps writing `DATABASE_URL=postgresql://platform:...` into `platform.env`, and derives `provider.env` from the same union (so `provider.env` also carries the legacy `platform` URL). After N7 those URLs point at a dead login: a missing `provider-database.env` (W4/P1 fallback) or any new `platform.env` consumer fails. **Open (non-blocking for N7 execution; blocking for a clean end state):** change the renderer/templates (A9) so `platform.env`/`provider.env` no longer carry the legacy login URL, and keep W5/P-WS1 and `provider-database.env` independent.

## L3 — independence proof limits (ADDED §3/§4)
- `n7-verify.sh` proves for the independent roles: own-secret login to the own database (`independent_<role> login_own_db`), a live non-psql service session seen in >=1 sample for runtime (and platform jobs), and catalog + real-connect refusal across databases (no cross-database CONNECT).
- It does NOT prove: the independent secrets differ from the legacy secrets; role membership (N7 does not revoke membership; bridge membership is info only); the running containers' effective user (the container scan only checks that no running container NAMES a legacy login in `DATABASE_URL`/`PGUSER`); flag/provider configuration; ownership of attached secret ARNs. Record these limits; do not over-claim.

## L4 — migrator env precondition (ADDED §6 / P1)
- After N7, a normal TEST deploy through `run-provider-migrate-on-host.sh` also needs **`provider-migrator.env` present** (`:9,:43-47`; default `/opt/kx/env/provider-migrator.env`; absent -> exit 65 "migrator credential env file is not configured on the host"). Precondition for the post-apply normal-deploy check; confirm it carries a migrator login (not the runtime role).

## L5 — session termination order (ADDED §2; see M1)
- Retire commits `NOLOGIN` for the fixed three roles in ONE transaction first (`n7-legacy-login-retire.sql`), then the separate terminate file ends every legacy session (`pg_terminate_backend`; refuses unless all three are NOLOGIN). Restore never ends a session.

## Re-review
All Q-1141 findings (M1-M4, L1-L5) are addressed above; they are text corrections only. Risk 4 still needs a non-Claude non-author reviewer in addition to the q1141 record. No code was touched; no AWS/TEST revocation was executed; nothing here is N7 evidence. Local-draft basis: Q-1004 ANSWER `20270101T1026Z`, Q-1141 `20270101T1037Z`.
