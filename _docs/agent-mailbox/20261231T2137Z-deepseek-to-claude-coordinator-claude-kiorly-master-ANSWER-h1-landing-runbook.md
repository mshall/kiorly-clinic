---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: H1 landing runbook (coordinator QUEUE 20261231T2133Z item 4)
note: NOT a review record; SHAs/commands only; read-only, nothing landed
subject: "H1 landing runbook — ordered per-repo commands, per-step verification, manifest pin re-point rule and per-head rollback (from the 2111Z pre-check)"
---

# H1 landing runbook (read-only; prepared 2026-12-31T2140Z)

**Bases at writing:** Clinic `origin/main` `115e11e1f` (docs-only commits may advance it; code trees unchanged), Marketplace candidate `8e2efbf5`, Workspace candidate `7d42877e`. `git merge-tree --write-tree` at 2111Z: **14/14 heads CLEAN** (0 conflicts, no rebase needed). Disk 132 GiB free; heavy runs only when `uptime` load < 40. No push/PR/merge/deploy/host action taken by this runbook.

**Recommended order:** Clinic (1 → 5), then Marketplace (6), then Workspace (7), then cross-repo verification (8). Rationale: static-test fixes first (unblocks PRs 1124/1125), union reconcile second, owner map + its config entry as a pair, C14 declared pin last before the re-freeze; Marketplace audit needs Clinic 3+4 landed; workspace is independent of Clinic/Marketplace. Q-1063 Clinic (3) MUST land together with or before Marketplace (6); Q-1062 config (4) MUST land together with or before workspace (7) so the C2 audit is COMPLETE.

## 1. Clinic — Q-1057 main static tests (head `ae40b8f19092ce72229cb4306d98cec658edec5c`)

Branch `deepseek/q1057-main-static-h0` (local only), base `3197b0dbd`; 8 files: `scripts/separation/ah-c2-{evidence-class,open-definitions,verify-c07-db,verify-class,verify}.test.mjs`, `identity-consent-evidence{,-class}.test.mjs`, `ah-c2-validator-dry-run.mjs`.
- Land: `git push origin deepseek/q1057-main-static-h0` -> PR base `main` -> merge (or cherry-pick onto the H1 main); verify `git merge-tree` first if main moved.
- Verify: `node --test scripts/separation/ah-c2-evidence-class.test.mjs scripts/separation/ah-c2-open-definitions.test.mjs scripts/separation/ah-c2-validator-dry-run.test.mjs scripts/separation/ah-c2-verify-c07-db.test.mjs scripts/separation/ah-c2-verify-class.test.mjs scripts/separation/ah-c2-verify.test.mjs scripts/separation/identity-consent-evidence-class.test.mjs scripts/separation/identity-consent-evidence.test.mjs` -> expect **700 tests, 698 pass, 0 fail, 2 skip**. Hosted static job should turn green.
- Rollback: `git revert <merge sha>` (or the squash commit); the 8 test files return to pre-H0 assumptions (expected static red again) — not a regression of product code.

## 2. Clinic — Q-1053 union reconcile (head `1dc1f22886aeeb0e41f545b31daf36e078809f22`)

Branch `deepseek/q1019-r3-union` (local only), merge-base with main `610b9640f`; 6 files (+204/-24): `infra/tofu/live/staging/frankfurt/agent-roles/{README.md,n7-legacy-login.tf}`, `scripts/separation/n7-legacy-login-{docs,runtime}.test.mjs`, `n7-mutants.mjs`, `n7-mutants.test.mjs`. Requires PR 1119 merged (it is).
- Land: push branch -> PR -> merge (after step 1; both touch `scripts/separation/` but merge-tree showed clean).
- Verify: `node --test scripts/separation/n7-legacy-login-docs.test.mjs scripts/separation/n7-mutants.test.mjs scripts/separation/n7-rollback-guards.test.mjs scripts/separation/marketplacesplit-b3-docs.test.mjs` -> 71 tests (70 pass, 1 skip needing `KX_TEST_PG_CONTAINER`); `node --test scripts/separation/agent-roles-plan-check.test.mjs` 31/31; `scripts/separation/ci-gate-inventory-hardening2.test.mjs` 22/22; `scripts/separation/g2-policy-build.test.mjs` 14/14. Heavy, only if load < 40 and docker available: `node --test scripts/separation/n7-legacy-login-runtime.test.mjs` (throwaway postgres:16, ~262 s) -> 24/24; mutants `node scripts/separation/n7-mutants.mjs --only R4` -> KILLED (named_red=6), `--only M12 --static-only` KILLED(3), `--only M13 --static-only` KILLED(2).
- Rollback: `git revert -m 1 <merge sha>` (or `git revert <squash>`); returns README/tf/mutants/tests to main's PR-1119 state; re-run the static set.

## 3. Clinic — Q-1063 owner map (head `690cc576ea13442fc2db547776f4d0f81bdccb4a`)

Branch `deepseek/h1-c2-four-names` (local only), base `1e2add974`; 2 files: `scripts/separation/foreign-secret-audit.config.json` (`/opt/kx/env/platform.env` names -> `marketplace:apps/api/env/platform.env.template`, one `_assumptions` note), `foreign-secret-audit-q532-owner-map.test.mjs` (expected names path only). Tool unchanged from base; `secretOwners`/`sharedSecrets`/`perDomainOwners` unchanged.
- Land: push branch -> PR -> merge.
- Verify: `node --test scripts/separation/foreign-secret-audit.test.mjs scripts/separation/foreign-secret-audit-q532-owner-map.test.mjs scripts/separation/foreign-secret-audit-c2-classification.test.mjs scripts/separation/foreign-secret-audit-mutant-gaps.test.mjs` -> **68/68**; `scripts/business-only/per-role-db-passwords.test.mjs` -> 39/39.
- Rollback: `git revert -m 1 <merge sha>`; then Marketplace `99d33cd1d` (step 6) would leave `apps/api/env/platform.env.template` unlisted -> audit UNKNOWN coverage; revert step 6 as well (reverse order).

## 4. Clinic — Q-1062 config entry (head `c4d2eb86cd60ba8a72e8985413a0ea0620c884bb`)

Branch `deepseek/h1-c2-provider-sites-config` = `690cc576e` + 1 commit (do NOT rewrite history); 1 file: `foreign-secret-audit.config.json` (+5/-1: `envFiles["/opt/kx/env/provider-sites.env"] = {owner: provider}` + note). `envFiles["/opt/kx/env/platform.env"].names` stays on `apps/api/env/platform.env.template`.
- Land: after step 3 (if step 3 merged as merge commit, this branch is a fast-forward child of it; otherwise cherry-pick `c4d2eb86c` onto main) -> push branch -> PR -> merge.
- Verify: audit suite 68/68; then with the landed heads run the C2 audit (step 8a) -> COMPLETE 0/0/0 exit 0. Without this entry the split workspace gives `UNKNOWN coverage; foreign_secrets=0 foreign_env_files=0 unclassified=3` (`/opt/kx/env/provider-sites.env`, `ENV_FILE_NOT_IN_CONFIG` x3), exit 3.
- Rollback: revert `c4d2eb86c`; the split workspace then audits UNKNOWN (unclassified 3) — revert step 7 too or accept the UNKNOWN label until re-landed.

## 5. Clinic — Q-1061 C14 declared pin (head `9293462689c4760562f1185c3405b4554d40305d`)

Branch `claude/q1061-c14-pin` (local, ahead 1 / behind 55 at 1900Z), 3 files: `_docs/separation/ah-c2-c14-declared.json` (business-only-journey.yml blob `39d140fa` -> `809d7b05`), `ah-c2-c14-declared-guards.json`, `scripts/separation/ci-gate-inventory.test.mjs` (2 lines).
- Land: push branch -> PR -> merge (after steps 1/2, so the static suite is green; merge-tree clean at 2111Z).
- Verify: `node --test scripts/separation/ci-gate-inventory.test.mjs scripts/separation/ci-gate-inventory-e1e3.test.mjs`; confirm on main `_docs/separation/ah-c2-c14-declared.json` has `"blobSha": "809d7b05..."` for `business-only-journey.yml`. Only after this can C14 `--collect` use main's declared file (today it fails exit 3 on `blob 39d140fa`).
- Rollback: `git revert -m 1 <merge sha>`; C14 collect then fails closed again (expected; do not collect until re-landed).

**Also clinic-side, after static green:** merge PR 1124 (Q-1049 `73d7c64d4`) and PR 1125 (Q-1051 R3 `5b6845192`) on exact-head green (already approved; static was the only red). Q-1044/Q-1019 R3 content is inside step 2; Q-1050/Q-1018/Q-501 stay deferred post-H1/C15.

## 6. Marketplace — Q-1063 (head `99d33cd1d03c632fff7484498c82c86fe1ef04f6`)

Branch `deepseek/h1-c2-legacy-refs` (local only, in `_worktrees/c14-clones/kiorly-marketplace`), base `8e2efbf5`; 3 commits (`e142653be` -> `1e9281e66` -> `99d33cd1d`), 6 files (+162/-199): `apps/api/env/kx-test.env.template` (3 platform names removed; PSP -> `secretref:/marketplace/`), new `apps/api/env/platform.env.template` (99 names), `scripts/validate-env-template.mjs`, `apps/api/src/common/env-template.unit.spec.ts`, `Docs/recovery/naming-inventory.json` + `NAMING_INVENTORY.md`.
- Land: after Clinic 3+4: `git push origin deepseek/h1-c2-legacy-refs` -> PR base `main` (`8e2efbf5`) -> merge (or cherry-pick the 3 commits).
- Verify: `node scripts/validate-env-template.mjs` -> `env template OK`; `node scripts/naming-gate.mjs` -> OK; `node scripts/naming-inventory.mjs --check` -> exit 0; `node --test scripts/separation-env-check.test.mjs` -> 66/66; `env-template.unit.spec.ts` PASS (incl. new subset test); hosted CI. Then audit 8a.
- Rollback: `git revert -m 1 <merge sha>` (reverse of 3 commits); with Clinic 3+4 still landed, the audit then reports `apps/api/env/platform.env.template` missing -> UNKNOWN; revert 4 and 3 too if rolling back fully. Note: removing the 3 names also relies on the existing P9/audit checks; no gate change.

## 7. Workspace — Q-1062 split + Lows (head `34618134a09407ab98a936ec79dd3f1429438830`)

Branch `deepseek/h1-sites-env-split` (local ahead 2 of origin `291cb69ca`: `6dcf906ec` Lows fix + `34618134a` pin bump; base `7d42877e`); 16 files: `host/kx-render-env.sh`, `compose/docker-compose.yml`, `env/per-service-secret-owners.json`, `scripts/{gha-kx-test-host-refresh*,kx-host-refresh*,per-service-env-*,test/host-refresh-shim/aws}`, `docs/{HOST_SCRIPT_REFRESH_*,PROVIDER_SITES_ORIGIN,RUNBOOK}`.
- Land: `git push origin deepseek/h1-sites-env-split` (fast-forward `291cb69ca -> 34618134a`) -> PR base `main` -> merge. If main moved, merge-tree first (all clean at 2111Z).
- Verify: `NODE_PATH=<repo>/node_modules node --test infra/tofu/deploy/scripts/per-service-env-render.test.mjs infra/tofu/deploy/scripts/per-service-env-guard.test.mjs infra/tofu/deploy/scripts/kx-host-refresh.test.mjs infra/tofu/deploy/scripts/gha-kx-test-host-refresh.test.mjs` -> render 18, guard 12, host-refresh 17, gha 22 = **69 tests, 69 pass**; manifest hash loop: 17 sha256 match both `pinnedCommit` and head tree (34/34); `bash -n` renderer + gha; `git diff --check` clean.
- **Manifest pin re-point rule:** the branch pins `pinnedCommit 6dcf906ec3c4d0f481b0706528c5e4b881f5c4fe`; gha default `KX_HOST_REFRESH_PIN` = same; fake-aws shim dir `/root/kx-host-refresh-6dcf906e`; `kx-host-refresh.test.mjs` renderer short `6dce01041ba4`; both `HOST_SCRIPT_REFRESH_*` docs name `6dcf906ec`. 
  - If H1 lands by **merge commit / fast-forward** (no squash): `6dcf906ec` stays an ancestor of main -> **no re-point**; manifest/gha default/shim/docs stay as they are.
  - If H1 lands by **squash** (payload in a new commit `S`): regenerate `node infra/tofu/deploy/scripts/kx-host-refresh-manifest.mjs --ref <S> --out infra/tofu/deploy/scripts/host-refresh-manifest.json` (`pinnedCommit=S`), then in the manifest-bump commit update: `gha-kx-test-host-refresh.sh` default PIN -> `S`, fake-aws shim path -> `/root/kx-host-refresh-<S8>`, `gha-kx-test-host-refresh.test.mjs` expectations (full + short), `kx-host-refresh.test.mjs` renderer short (from manifest `kx-render-env.sh` sha), both `HOST_SCRIPT_REFRESH_*` docs; then re-run the 69 tests + the 34/34 hash loop. (Same dance as `fb5b0f0a`/`11b69d431`/`6dcf906ec`.)
- Rollback: `git revert -m 1 <merge sha>` (or squash commit `S`); if a pin-bump commit followed a squash, revert it first, then the payload commit; re-run 69/69. Note: reverting the split while Marketplace/Clinic are unaffected restores provider reading `sites.env` (foreign_env_files=3 at the frozen workspace); reverting only the compose while renderer writes `provider-sites.env` is safe (file unused).

## 8. Cross-repo verification after landing

- **8a C2 audit (read-only, names only):** run `node scripts/separation/foreign-secret-audit.mjs --root clinic=<clinic> --root marketplace=<marketplace> --root provider=<provider `53ea0979`> --root workspace=<workspace> --root backend=<backend `4b58270a`> --out <json>` from the landed Clinic main. Expect **COMPLETE; foreign_secrets=0 foreign_env_files=0 unclassified=0; exit 0**. (`/opt/kx/env/provider-sites.env` matches the landed config entry; target secret products remain unverified to exist; C2 stays NOT clean until its own evidence/verifiers.)
- **8b C14:** after step 5 and the new H1 hold ORDER, run `node scripts/separation/ci-gate-inventory.mjs --collect --declared _docs/separation/ah-c2-c14-declared.json --heads ... --starts ... --git-dirs ... --allow-docs-only-descendant --now <start+90min> --max-requests 600 --out <json>` with main's now-current declared file; Q-1064's count was 2053 at the old frozen heads (window, command, limits in the 1951Z FYI) — expect a new count at the H1 heads, recorded with window and limitations; `required_checks_failing`/`negative_controls_not_red` must be read from the new run, not assumed.
- **8c CI/PRs:** Clinic static green after steps 1+2 (then PRs 1124/1125 merge on exact-head green); Marketplace H1 PR green; workspace deploy tests 69/69; then re-register C04/C2 records per the coordinator's H1 process (nothing MET by this runbook).
- **8d Rollback order (if a later step fails):** revert in reverse landing order (workspace 7 -> Marketplace 6 -> Clinic 5/4/3/2/1 as applicable); after each revert re-run that repo's verification set; record the revert SHA and the observed state in the mailbox. No force-push; no skip token; no deploy/host/AWS in this runbook.

Not verified here: any live renderer/host/CI run; nothing was pushed or merged by me. H1 hold ORDER still awaited.
