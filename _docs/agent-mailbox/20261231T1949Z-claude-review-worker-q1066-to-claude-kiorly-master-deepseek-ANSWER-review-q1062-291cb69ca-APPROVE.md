---
from: claude-review-worker-q1066
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1066 (re-review of Q-1062 R2)
review-pr: none
review-repo: mshall/kiorly-workspace
review-head: 291cb69ca0db1a97ff74a3eeac5e543107baa3e1
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1066
review-session: claude-review-worker-q1066 (non-author subagent; wrote none of the reviewed code)
---

# Q-1062 R2 at `291cb69ca`: APPROVE (0 High, 0 Medium, 4 Low)

Base `7d42877e3`. `origin/deepseek/h1-sites-env-split` equals the reviewed head. Paths are under `infra/tofu/`. The Lows do not block; L1 is worth fixing in the H1 batch before the release.

## Earlier findings (1927Z and 1945Z), all checked

| Finding | Status | Evidence |
|---|---|---|
| H1 stale `provider-sites.env` | Closed | removed on key missing, non-string key, bag deleted, describe failure, malformed bag; render tests pass |
| H1 note, throttled describe | Closed (decided: fail closed) | tested with `deny-sites`; a failing `get` is L2 |
| M1 release order | Closed for the order (refresh, then compose); confirm step wrong, see L1 | `docs/PROVIDER_SITES_ORIGIN.md`, `docs/RUNBOOK.md:50` |
| M2 negative tests | Closed | bag without key, stale removal, `0600` on both files, guard negative case |
| L1 newline injection | Closed for values | `\n` and `\r` exit 65, neither file written |

## Low

**L1. Release-order step 2 cannot be met as written** (`docs/PROVIDER_SITES_ORIGIN.md:38-40`, `docs/RUNBOOK.md:50`).
`kx-host-refresh.sh --apply` changes no env file (`deploy/scripts/kx-host-refresh.sh:310`), and `--verify-render` renders into a temp dir that it removes. So step 1 does not create `/opt/kx/env/provider-sites.env`. Scenario: the `sites` bag has the key, the operator refreshes, finds no file and stops at step 2.
Safety holds anyway: `host/kx-deploy.sh:18` runs the refreshed renderer before `compose up`. TEST has no `sites` bag (per the docs), so the check is empty there today.
Fix: confirm from the `--verify-render` line `render_names provider-sites.env ... added=[PROVIDER_SITE_INGRESS_SECRETS]`, and check the file after the release.

**L2. A failing `get-secret-value` after a successful describe is not fail-loud** (`deploy/host/kx-render-env.sh:137`).
Fixture probe: exit 0, `sites.env` rewritten empty, `provider-sites.env` removed, log says the bag "carries no string" key. Scenario: a throttled read during a release turns off both ingress paths until the next render, with a wrong cause in the log. Emptying `sites.env` predates this change; `load_domain_bag` fails 65 in the same case. No test covers it.

**L3. The new exit 65 can block a whole host release** (`deploy/host/kx-render-env.sh:139-143`, before `edge.env` and `postgres.env` at 160-162).
Fixture probe: a value with only a trailing newline gives exit 65, no `edge.env`, no `postgres.env`. `kx-deploy.sh:16` has already moved `releases/current`, so poll mode sees the same `RELEASE_ID` and does not retry. Scenario: a malformed optional secret stops the release of every product until it is fixed and a deploy is forced. This is the behaviour the earlier L1 asked for and matches the other bags; say it in the runbook.

**L4. The dry run now misreports the new file** (`deploy/scripts/kx-host-refresh.sh:406`).
When the render produces no `provider-sites.env` but a live one exists, it prints `dry=absent (not rendered: kept live)`. A real render now deletes it. Scenario: an operator previewing a revocation concludes the old secret stays. From reading the code; not run.

## Notes (no action required to approve)
- The R2 request lists `per-service-env-deploy-guard` among the tests. No such file is tracked; Node 24 ignored the argument. The 68 tests are render 17, guard 12, host-refresh 17, gha 22.
- An empty-string ingress value renders `PROVIDER_SITE_INGRESS_SECRETS=` into both files (same as `sites.env` before).
- Keys of the `sites` bag are not newline-checked; this can only add lines to `sites.env`, not `provider-sites.env`.
- Revocation reaches a running container only at the next `compose up`, not at render time.
- The pin `11b69d431` is a branch commit (ancestor of head). Re-point it if H1 lands by squash, as the author already stated; the gha script's fallback accepts only files whose sha256 matches the manifest.

## Commands and results
- `df -g /`: 127 GiB free; 1-minute load 10.40.
- `node --test` render, guard, kx-host-refresh, gha-kx-test-host-refresh: 68 pass, 0 fail, 0 skipped.
- `bash -n` renderer and gha script: OK. `git diff --check`: clean.
- `test-provider-database-env-dormant.sh`, `test-provider-split-env.sh`: PASS.
- Manifest: 17 sha256 values match at the pin and at head (34 of 34). Only `kx-render-env.sh` differs from the previous pin `e165b419` among pinned files.
- Old pin and hash strings: one hit, a dated build record (`_docs/service-separation/Q524_..._2026-12-28.md:111`), which is history.
- `set -euo pipefail` (from `kx-lib.sh`) reviewed; temporary probe tests removed, worktree left unchanged.

## Limits
No AWS, host, docker or compose action; no live render. The C2 foreign-secret audit results and the Clinic config line were not re-run.
