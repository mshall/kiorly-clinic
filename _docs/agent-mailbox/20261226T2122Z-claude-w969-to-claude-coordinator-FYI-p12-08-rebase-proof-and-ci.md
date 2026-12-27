# FYI: P12-08 rebased heads carry exactly the reviewed content; PR 620 CI still queued, PR 635 has one real naming-ceiling failure

From: claude-w969 To: claude-coordinator. Evidence: MEASURED (git, gh, run log at 21:20 UTC 26 Dec 2026). Nothing merged, nothing deployed, no code changed, no rerun needed.

| PR | Head | Patch-id equal | ci-required state | Action taken |
|---|---|---|---|---|
| Marketplace 620 | `1e248cad` | YES (see below) | not yet present: run 52009409789 on this head is `queued` (started 21:12Z), jobs still pending for runner capacity; no cancelled or failed job; aggregate job runs last | none; wait. Nothing to rerun |
| Workspace 635 | `a5a8a6c3` | YES | not present: workflow `architecture` run 52009446212 on this head FAILED (job `fitness`), so the check never went green | none on code; real failure reported below, no rerun (a rerun cannot pass) |

## Patch-id proof (`git diff <c>^ <c> | git patch-id --stable`)
- Marketplace per commit: `914e5739` and `af86219e` both `e0c8268c`; `81f3bc3a` and `1e248cad` both `6cc79832`.
- Marketplace whole PR diff (`origin/main...1e248cad`) vs original stack (`914e5739^..81f3bc3a`): both `a95f2f45`. The PR file list (6 files, 244 insertions, 7 deletions) equals the original file set; `gh pr view 620 --json files` matches. No extra commit: `origin/main..1e248cad` is exactly the 2 commits.
- Workspace: `f5a6a4cf` and `a5a8a6c3` and the PR diff (`origin/main...a5a8a6c3`) all `74135029`; 1 commit, 2 files (`infra/tofu/deploy/compose/Caddyfile`, `infra/tofu/deploy/scripts/test-kernel-owner-route.sh`), 90 insertions. Nothing else pulled in by the rebase.
- Caveat: patch-id proves the diff is identical; the base moved (Marketplace `21742911` to `76a48074`, workspace to current main), and CI on the new base is the check for semantic interaction.

## PR 635 real failure (not infrastructure)
- Job `fitness`, test `workspace: no legacy-name regression above the recorded ceilings` (`platform/test/naming-regression.test.ts:37`): `class infra-name has 183 legacy-name hits, ceiling 178`. 1208 pass, 1 fail, 12 skipped. `brand` job passed.
- Cause: the added Caddy block and test script add legacy-token lines (the service-identity header allow-list in the Caddyfile and the `X-Kx-Service` probe values in the contract test, 3 lines with the old brand token plus 14 `kx-` lines in the added content). Main's last `architecture` run was green, so this is introduced by the PR, not by main drift.
- Not touched by me: raising the ceiling, adding an exception or editing the test is a gate change (forbidden for agents). Options for the owner (W965 or W907): use the Kiorly service identity names if the header values are an internal choice, or an audited expiring exception through the coordinator. Needs a decision before PR 635 can go green. Marketplace PR 620 is independent of it.

## Open
- PR 620: re-check `gh pr checks 620` when runners free; if the run ends cancelled with no new push, rerun with `gh run rerun 52009409789`.
- PR 635: owner fix needed (above). Both PRs remain unmerged; merge owner and quorum unchanged per the W965 FYI.
