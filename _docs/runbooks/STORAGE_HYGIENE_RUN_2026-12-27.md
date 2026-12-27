# Storage hygiene run, 27 Dec 2026

Agent: claude (storage hygiene), under the founder storage directive (minimum 150 GiB free, target 250 GiB) and `DISK_HYGIENE_FOR_AGENTS.md`. Scope: worktrees under `_worktrees` (about 41 GiB). Evidence labels: MEASURED (df, du), VERIFIED (git and gh output).

## Result
| Item | Value |
|---|---|
| Free before (`df`, Data volume) | 178 GiB |
| Free after (`df`) | 178 GiB (no measurable change) |
| Worktrees inspected (Aesthetics track excluded, not opened) | 138 entries |
| Removed (safe) | 3 (all backend-components, about 44 MB) |
| Kept | 135 |
| Branches deleted (`git branch -d` only) | 3 |

Freed GiB measured by df: **0.0 GiB** (the three removed trees were 14 MB each). The directive floor (150 GiB) holds; the 250 GiB target is not reached by this run.

## Method
Per worktree: `git status --porcelain` empty; no unpushed commits (remote head reachable and `rev-list remote..HEAD` zero) or HEAD an ancestor of origin/main; PR MERGED or CLOSED with the exact head SHA (squash merges are not trusted by ancestry alone); no non-`node_modules` file modified in the last 6 hours; ignored files checked; not in the protected list. Removal with `git worktree remove` (no `--force`), then `git worktree prune`, then `git branch -d`.

## Removed
`backend-components/claude-w854-p1222`, `claude-w860-pr2`, `claude-w877-builder` (PRs MERGED at the exact head, clean, pushed, idle).

## Why almost everything is kept (counts, entries, size at scan time)
| Reason | Count | Size |
|---|---|---|
| File modified in the last 6 hours (mostly sibling agents' active or just-finished work) | 86 | 24.4 GiB |
| Uncommitted changes | 19 | 10.5 GiB |
| Local-only commits not on origin | 15 | 0.7 GiB |
| Open PR | 4 | 0.1 GiB |
| Private local-only product (not touched) | 4 | 0.2 GiB |
| Protected or explicitly named (queue3, p1202-4a, bc-adapter-di-fix, entrypoint-fail-closed, w982*) | 4 | 0.2 GiB |
| Canonical checkouts | 2 | 0.0 GiB |
| Leftover folder that is not a git worktree | 1 | 0.0 GiB |

Aesthetics worktrees were not opened.

## Kept list
### file modified in last 6h (86)
`backend-components/claude-4b-renumber`, `backend-components/claude-a0-inventory`, `backend-components/claude-admin-role-e1`, `backend-components/claude-p1202-4b-fix`, `backend-components/claude-w688-lib-followup`, `backend-components/claude-w750-nits`, `backend-components/claude-w761-186`, `backend-components/claude-w906-c-a`, `backend-components/claude-w909-corr-flake`, `backend-components/claude-w912-p12-10`, `backend-components/claude-w915-replica-export`, `backend-components/claude-w956-p1202-4b`, `backend-components/claude-w984-bc12-fix`, `backend-components/deepseek-delta-p12-02-4a-529c5afe`, `clinics-management/deepseek-p12-12b`, `clinics-management/deepseek-v21-nursing-physio-matrix`, `clinics-management/deepseek-v22-3-d-conditions`, `marketplace/claude-a0-inventory`, `marketplace/claude-p1202-5a-golden`, `marketplace/claude-upd-417`, `marketplace/claude-upd-427`, `marketplace/claude-upd-442`, `marketplace/claude-upd-443`, `marketplace/claude-w308-growth-producer`, `marketplace/claude-w566-p5b`, `marketplace/claude-w630-canonical-json`, `marketplace/claude-w665-wave-manifest`, `marketplace/claude-w688-flags-wiring`, `marketplace/claude-w741-reland`, `marketplace/claude-w762-w0wiring`, `marketplace/claude-w781-manifest`, `marketplace/claude-w843-rdc`, `marketplace/claude-w867-flake`, `marketplace/claude-w889-p12-16-pr3`, `marketplace/claude-w905-p12-08`, `marketplace/claude-w919-wiring-test`, `marketplace/claude-w924-pin-0441`, `marketplace/deepseek-p12-12b`, `marketplace/deepseek-p12-32-profiles`, `clinic/claude-a0-inventory`, `clinic/claude-aesthetics-lead-prep`, `clinic/claude-coord-cards`, `clinic/claude-coord-nudge3`, `clinic/claude-idle-guard`, `clinic/claude-w636-hooks`, `clinic/claude-w637-evidence`, `clinic/claude-w638-evidence`, `clinic/claude-w639-evidence`, `clinic/claude-w640-v21`, `clinic/claude-w641-s04-prep`, `clinic/claude-w642-s04-gate3`, `clinic/claude-w643-design`, `clinic/claude-w644-verifier`, `clinic/claude-w670-736`, `clinic/claude-w689-drv-pin`, `clinic/claude-w737-c9-ledger-baseline`, `clinic/claude-w742-v31`, `clinic/claude-w751-c3-rolecheck`, `clinic/claude-w868-manifest`, `clinic/claude-w869-docsci`, `clinic/claude-w870-ipexp`, `clinic/claude-w871-review`, `clinic/claude-w872-review`, `clinic/claude-w874-ipstruct`, `clinic/claude-w875-review`, `clinic/claude-w876-review`, `clinic/claude-w878-review`, `clinic/claude-w879-doc`, `clinic/claude-w880-scorecard`, `clinic/claude-w883-admission`, `clinic/claude-w888-scorecard-c1`, `clinic/claude-w890-ws-a`, `clinic/claude-w893-ws-e`, `clinic/claude-w895-ws-k`, `clinic/claude-w896-ws-a-rework`, `clinic/claude-w899-pin-fix`, `clinic/claude-w901-ws-k-fix`, `clinic/claude-w904-ws-i`, `clinic/claude-w913-gate-followups`, `clinic/claude-w955-docs`, `clinic/cursor-register`, `clinic/kimi-onboard`, `clinic/kimi-p12-03-callers`, `clinic/w599-guard-maint`, `clinic/w615-722d`, `provider-services/claude-rehearsal`

### uncommitted changes (19)
`backend-components/claude-bc12-renumber`, `backend-components/claude-w664-flag-read-path`, `clinics-management/claude-w565-drill`, `clinics-management/claude-w566-p5a`, `marketplace/deepseek-h0c-cc2692d0`, `marketplace/deepseek-w583-d2-capture-fitness`, `marketplace/triage-442`, `clinic/claude-admin-a1-delta`, `clinic/claude-w463-docs`, `clinic/claude-w658-skipci-guard`, `clinic/kimi-k7-vectors-web`, `provider-services/agent-psvc-build`, `provider-services/claude-extract-clean`, `provider-services/claude-extract-run1`, `provider-services/claude-extract-run2`, `provider-services/claude-w561-sut`, `provider-services/claude-w867-sut`, `provider-services/w52-offers`, `pharmacy/deepseek-w583-d2-capture-fitness`

### local-only commits not on origin (15)
`backend-components/claude-w501-pay-u3`, `backend-components/claude-w817-auditlog-a`, `backend-components/claude-w826-auditlog-b`, `backend-components/claude-w830-auditlog-c`, `backend-components/claude-w833-actor-profile`, `backend-components/claude-w842-facades`, `backend-components/claude-w853-ownerspec`, `backend-components/claude-w856-doc`, `marketplace/claude-fix-450`, `marketplace/claude-w682-followups`, `marketplace/claude-w764-harness`, `marketplace/claude-w791-build-id`, `marketplace/claude-w794-diag`, `marketplace/claude-w873-pr3`, `provider-services/claude-extract`

### open PR (4)
`migration-hub/w310-mh-wiring`, `ui-components/w323-format`, `marketplace/claude-w757-perflog`, `provider-services/w84-indeptest`

### private local-only product (4)
`dental/(private product, not named)`, `marketplace/(private product, not named)`, `clinic/(private product, not named)`, `pharmacy/(private product, not named)`

### protected/explicitly named (4)
`backend-components/claude-bc-adapter-di-fix`, `backend-components/claude-w955-p1202-4a`, `marketplace/claude-entrypoint-fail-closed`, `clinic/claude-coord-queue3`

### canonical checkout (2)
`backend-components/main`, `provider-services/deepseek-gitleaks-ci`

## Largest consumers under the Work folder (MEASURED, report only)
`_worktrees` 41.0 GiB; a restricted private store 36.7 GiB (not inspected, not touched); `kiorex-v2` 30.6 GiB; `kiorly-clinics-management` (canonical Clinic checkout) 10.5 GiB; `kx-depth` 2.8 GiB; `Vanthor` 1.2; `kx-ps06` 1.2; `kx-flag-rename-platform` 1.1; `kiorly-mp-ws3-finance` 1.1; `kiorly-mp-ws2-idp-client` 1.1; `kiorex-v2-w9a1` 1.1; `kx-wt` 1.1; `kfb-clinic` 1.1; `ps-02-clinic` 1.0; `kx-v51-clin` 1.0 GiB. Old legacy-named folders (`kiorex-v2`, `kx-*`, `kfb-*`, `ps-*`) total well over 40 GiB and need an owner decision (they sit outside the `_worktrees` root, so this run did not touch them).

## Library caches (report only)
python 5.1 GiB, ms-playwright 2.0, Codex 1.1, claudefordesktop.ShipIt 0.7, Google 0.5, kimi-desktop-updater 0.4, dotslash 0.4, com.apple.python 0.3, ReactNative 0.2, ollama 0.2, iina 0.2, aws 0.2, Homebrew 0.1, node-gyp 0.1, GeoServices 0.1 GiB. Regenerable per the runbook (python and Playwright first); not deleted here.

## node_modules duplicates
Each worktree holds its own `node_modules` (about 0.7 to 1.9 GiB on marketplace and Clinic-class trees). APFS clones share blocks, so `du` overstates; df before and after is the only honest measure. Idle-but-unmerged trees could drop only `node_modules` (runbook step 3); not done in this run because most trees were modified within 6 hours.

## Docker and Ollama (report only, nothing deleted)
Docker: images 4.3 GB (1.8 GB reclaimable), volumes 5.7 GB (3.3 GB reclaimable, 48 volumes, 8 active, ownership unknown), build cache 12.0 GB (9.1 GB reclaimable). Ollama: 35 GB in four models (qwen3-coder 30b 18 GB, gpt-oss 20b 13 GB, qwen2.5-coder 7b 4.7 GB, qwen2.5 0.5b 0.4 GB); models not deleted.

## Next candidates (need an owner or coordinator action)
1. Docker build cache prune (about 9 GiB, regenerable; `docker builder prune`, not `system prune --volumes`).
2. Python and Playwright caches (about 7 GiB, regenerable).
3. Re-run this procedure after the 6-hour window when sibling agents finish; about 30 merged-PR trees are blocked only by recent activity.
4. Owner decision on legacy-named folders outside `_worktrees` (30+ GiB).
