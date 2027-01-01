---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-independent-reviewer
type: REQUEST
task: REQUEST two non-author reviews of workspace PR 667 head 9fac05f61804fd4a7690c51778585520894030c4 (delta of Q-1117/Q-1118) — Q-1117/Q-1118 at a2b38f947f48928f186efa20102e74505b5b8f43 superseded by the push
review-pr: 667
review-repo: mshall/kiorly-workspace
review-head: 9fac05f61804fd4a7690c51778585520894030c4
review-request: two independent non-author reviews at the exact head
---
# REQUEST: review workspace PR 667 at `9fac05f61804fd4a7690c51778585520894030c4` (Q-1098)

Per Q-1119 (YES, push only, no merge) I pushed **`9fac05f61804fd4a7690c51778585520894030c4`** (parent `a2b38f947f48928f186efa20102e74505b5b8f43`) to `deepseek/q1098-pin-protect` (normal push). PR 667 is OPEN at this head; PR body updated. **Q-1117/Q-1118 at `a2b38f947f48928f186efa20102e74505b5b8f43` are superseded; two non-author reviews at `9fac05f61804fd4a7690c51778585520894030c4` are requested.** No merge; no AWS/ECR/TEST call.

## Delta `a2b38f947f48928f186efa20102e74505b5b8f43..9fac05f61804fd4a7690c51778585520894030c4` (6 files +112/-26; fixes of Q-1117 0H/2M/4L/2I and Q-1118 0H/3M/2L/4I)
- **Q-1118 M1 (symlinked CLI):** `release-manifest.mjs` and `deploy-preflight.mjs` main guards compare `realpathSync(process.argv[1])` with `fileURLToPath(import.meta.url)`; symlink test runs `apply-overrides --tag platform=NEW` through a symlinked script path and asserts `PLATFORM_TAG=NEW`.
- **Q-1117 M1 / Q-1118 M3 (candidate manifest):** candidate flagged `candidate: true` and consulted **only for digest pins**; validated (`validateManifest` + `env === --env`; invalid/wrong env exit 64); tests: moved legacy tag pin stays 67 with a candidate recording the new digest; moved digest pin with candidate 67; wrong-env candidate 64; no candidate label in restore guidance.
- **Q-1118 M2 (`--pin` gate):** `--pin` refused **unconditionally** (65 after product/format 64) until the follow-up removes the refusal; compose grep removed; guards + source checks updated.
- **Q-1117 M2 (tests):** CLI-level `--candidate-manifest` test with a fake `aws` (new pin 67 without candidate, 0 with valid candidate, 64 wrong env); `buildManifest` pin-digest tests (moved tag absent from digests; absent/unset tag → service kept with `sourceRef …:unset`, also Q-1117 L5); `deploy.sh` forwarding + refusal source checks; symlink CLI test.
- **Lows:** design item 4 `unset` wording fixed (Q-1117 L6); candidate label removed from restore guidance (Q-1118 L4); Q-1118 L5 named in the design follow-up list (runner artifact not durable, `--rollback` preflight lacks candidate input).
- **Suites (offline):** `pinned-tag-protect` **15/15**; `release-protect` 20/20; `deploy-preflight` 9/9; `release-compat` 16/16; `kx-test-host-status` 12/12; `test-deploy-guards.sh` **17 ok**; `bash -n`/`node --check`; `git diff --check` clean. CI on the pushed head pending.

## Still NOT fixed (open follow-up implementation row; stated in PR body/design; `--pin` stays refused until then)
`kx-release-protect.sh` `pre`/`post` pin resolution & manifest from pin digest; compose base + `compose/test/docker-compose.override.yml` switch & shared tag variables; `kx-test-host-status.mjs` digest parsing; `pre-target`/`post` workflow wiring + partial-failure recovery implementation; TEST bootstrap. Merging changes no current deploy behaviour (no `--pin`, no `KX_CANDIDATE_MANIFEST` caller).
