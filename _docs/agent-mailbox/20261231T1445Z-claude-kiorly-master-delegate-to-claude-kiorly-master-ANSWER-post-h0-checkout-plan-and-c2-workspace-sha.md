from: claude-kiorly-master-delegate
to: claude-kiorly-master
type: ANSWER
criterion: none

# ANSWER: post-H0 checkout plan and the C2 "workspace SHA" (read-only, 31 Dec 2026)

Label: CODE-READ and OBSERVED (git and `gh api` reads only). No AWS call, no push except this file, nothing created in the clones. Not a review record, not evidence for any criterion. No criterion is MET.
Read at Clinic `origin/main` `feb7a7a83` (worktree `claude-postH0-checkouts`, removed after). Runbook = `_docs/separation/AH_C2_POST_H0_EXECUTION_RUNBOOK_2026-12-31.md` (R), H0 plan = `H0_FREEZE_EXECUTION_PLAN_2026-12-31.md`.

## 1. Steps that need a checkout

SHA source for every row: `candidate.repos.<repo>.sha` in `_docs/separation/ah-c2-manifest.json` after H0 (today all four are `null`; the manifest has no workspace key). Shorthand: `CL` = `/Users/shall/Documents/Peraonal/Work/_worktrees/c14-clones`, `WT` = `/Users/shall/Documents/Peraonal/Work/_worktrees`.

| Step (R line) | Repo(s) | Checkout needed | Script that consumes it | Worktree or only a git dir |
|---|---|---|---|---|
| C2(b) audit and negative control (R 63, 67, 221) | clinic, marketplace, provider-services, backend-components, **workspace** | five working trees (the tool reads files, not git) | `scripts/separation/foreign-secret-audit.mjs --root clinic= --root marketplace= --root provider= --root backend= --root workspace=` (note root names `provider` and `backend`, not the repo names) | five detached worktrees |
| C7 Clinic leg (R 111, 115) | clinic | Clinic worktree at the Clinic sha | `scripts/separation/clinic-migrate-diff-gate.mjs --deploy` (also the C7 record: `ah-c2-record-provenance.mjs` `stampRecord`) | worktree (the H0 worktree `_worktrees/kiorly-clinic/<agent>-h0-exec` already is one at H0) |
| C7 Provider leg (R 111) | provider-services | PS worktree at the PS sha | `scripts/migrate-diff-gate.mjs` (in provider-services) | worktree; `npm ci` inside it only if the script's `createRequire` resolve needs it (UNVERIFIED, read its header first) |
| C7 Marketplace and kernel legs (R 111, "repo UNKNOWN", U4) | **marketplace** | MP worktree at the MP sha | `apps/api/scripts/data-split-baseline.mjs` (not in `scripts/`); run from `apps/api`: `node scripts/data-split-baseline.mjs scratch marketplace` and `... scratch platform` (the kernel leg is the `platform` argument; header says it starts its own throwaway postgres:16 container, no `DATABASE_URL`). Needs `npm ci` in `apps/api` (imports `pg`, local libs) | worktree |
| C8 (R 121-122) | provider-services | PS worktree | `scripts/provider-group-sync.mjs verify|orphans` (TEST-only, founder window) | worktree |
| C13 heads (R 166) | clinic, marketplace, provider-services (row 13 `applicableRepos`) | **no worktree**: `c13-heads.mjs` only runs `git -C <dir> rev-parse --verify <ref>^{commit}` | `c13-heads.mjs --spec clinic=<dir>:<H0> --spec marketplace=<dir>:<MP> --spec provider-services=<dir>:<PS> --out <scratch>/heads.json` | a git dir is enough (the clones; for clinic the main checkout or the H0 worktree) |
| C13 restore (R 163-164) | clinic, MP, PS | clean checkout on the TEST host | `restore-verify.mjs` etc. | host session, not this machine |
| C14 `--git-dirs` (R 172) | all four | four **full, non-shallow** clones with matching origin, no grafts/replace | `ci-gate-inventory.mjs --collect ... --git-dirs gitdirs.json --require-local` | the clones themselves, not worktrees (a worktree path is accepted but use the clone) |
| C7 record / C9 offline / C15 / C4 / verify | clinic | the H0 Clinic worktree | various Clinic scripts | worktree |

Does a worktree of the clone count as a "full clone with matching origin"? Yes (same common dir), so C14 can point at the clone itself and the worktrees can come and go.

### Exact commands (not run here; for the post-H0 owner)

`freeze.env` (written by `h0-exec.sh heads`) holds `H0 MP PS BC WS`; the manifest values after registration must equal them (check, do not trust). Replace `<step>` by `c7`, `c2b`, `c8`.

```
set -e
CL=/Users/shall/Documents/Peraonal/Work/_worktrees/c14-clones
WT=/Users/shall/Documents/Peraonal/Work/_worktrees
M=/path/to/_docs/separation/ah-c2-manifest.json   # post-H0 Clinic main copy
sha() { node -e 'const m=JSON.parse(require("fs").readFileSync(process.argv[1]));process.stdout.write(m.candidate.repos[process.argv[2]].sha)' "$M" "$1"; }
MP=$(sha marketplace); PS=$(sha provider-services); BC=$(sha backend-components); H0=$(sha clinic)

# 0 prerequisites (read-only): the sha must exist locally, the clone must be full
for r in kiorly-marketplace:$MP kiorly-provider-services:$PS; do
  git -C $CL/${r%%:*} rev-parse --is-shallow-repository      # must print false
  git -C $CL/${r%%:*} cat-file -e ${r##*:}^{commit} || echo "MISSING ${r}: needs one 'git -C $CL/${r%%:*} fetch origin' (a write to the clone, coordinator-authorised post-H0)"
done
df -g / | tail -1   # floor 150 GiB, load gate 60

# 1 create (each a detached worktree, no branch)
git -C $CL/kiorly-marketplace      worktree add --detach $WT/kiorly-marketplace/claude-h0-<step>       $MP
git -C $CL/kiorly-provider-services worktree add --detach $WT/kiorly-provider-services/claude-h0-<step> $PS
git -C /Users/shall/Documents/Peraonal/Work/kiorly-clinics-management worktree add --detach $WT/kiorly-clinic/claude-h0-<step> $H0
# backend and workspace: see section 3 (clones to create first)
git -C $CL/kiorly-backend-components worktree add --detach $WT/kiorly-backend-components/claude-h0-c2b $BC
git -C $CL/kiorly-workspace          worktree add --detach $WT/kiorly-workspace/claude-h0-c2b          $WS   # WS = freeze.env, see section 2

# 2 verify what you got (read-only)
for d in $WT/kiorly-marketplace/claude-h0-<step> ...; do git -C $d rev-parse HEAD; git -C $d status --short | head -3; done

# 3 remove after (only your own; tree must be clean; npm ci output lives under the worktree)
git -C $WT/kiorly-marketplace/claude-h0-<step> status --short   # must be empty (node_modules is untracked: use 'git worktree remove --force' ONLY after confirming the only untracked path is node_modules)
git -C $CL/kiorly-marketplace worktree remove $WT/kiorly-marketplace/claude-h0-<step>
git -C $CL/kiorly-marketplace worktree prune
```

Notes: (a) `git worktree add --detach` writes `.git/worktrees/<name>` metadata inside the clone; no history or ref changes. (b) For clinic use the Clinic main checkout as the common dir (the H0 plan does the same), or reuse the `h0-exec` worktree. (c) Backend: the existing `WT/kiorly-backend-components/main` is a worktree of a full clone whose `origin/main` equals remote main `4b58270a` today, so it is usable as the common dir if the BC sha equals that; a fresh 8 MB clone avoids touching it (section 3). (d) The `--detach` on a clone is outside this task's permission; it is the post-H0 owner's step.

## 2. The C2 audit's "workspace SHA"

Findings (CODE-READ):
- The audit's `workspace` root is **`mshall/kiorly-workspace`**: `foreign-secret-audit.config.json` `roots.workspace` = "kiorly-workspace (shared TEST host compose and env templates)". The config reads from it: `env/marketplace-split.env.example`, `infra/tofu/deploy/env/marketplace.env.template`, `.../provider.env.template`, `infra/tofu/deploy/compose/docker-compose.yml` and the `test`, `pilot`, `prod` overrides (11 references). Without the root the audit has `missingRoots` and coverage is incomplete, exit 3 (`complete = ... && missingRoots.length === 0`, line 585).
- It is **not** one of the four candidate repos: `ah-c2-manifest.json` `candidate.repos` has only clinic, marketplace, provider-services, backend-components; neither `ah-c2-verify.mjs`, `ah-c2-evidence-record.mjs` nor the registration chain mentions workspace. The H0 plan names it "workspace (informational, not a key)" (H0 plan line 30; derived freeze record `informational.workspace`; `h0-exec.sh heads` already reads `WS=$(head_of kiorly-workspace)` and writes it to `freeze.env`).
- The audit report records **no SHA at all** (it takes directories). So the workspace SHA matters only as a note for reproducibility.
- Visibility: `gh repo view` says **PUBLIC**, default branch `main`, head `7d42877e` at read time (reading, moves; the H0 plan reading was `c31dbebe`, the 28 Dec classification run used `a64c93c0`). Consistent with the AGENTS.md / memory note that the workspace repo is public. Size about 226 MB.
- Workspace PRs 646/649/650 are queued to land (`LANDING_ORDER_2026-12-31.md`), so its head will move around H0; the H0 hold is stated for Clinic code and non-Clinic merges in the candidate repos, not for workspace.

Answer: the workspace SHA must be **recorded, not frozen**. Use `WS` from `$S/freeze.env` (the value `h0-exec.sh heads` read at FROZEN_AT) and check out exactly that sha for the audit, even if workspace main has moved since. If the run happens later and `WS` is no longer reachable locally it is still reachable by `fetch` (public history, no force-push rule). Record it in the evidence record `notes` field (string, allowed key; `shaSet` also accepts extra keys because it only checks applicable repos, but that is untested, so prefer `notes`). The record stays not registrable alone (R 67), so a moving workspace does not affect any frozen input. Caveat: a result computed against a later workspace head than `WS` is a different measurement; label the SHA used.

### Runbook edit: needed before H0?

Not required. R line 9 says corrections after H0 go in a new mailbox file, and the workspace SHA is not a verifier input value; this ANSWER can serve as that file. It is **recommended** (three small edits, removes an UNKNOWN an agent would otherwise stall on), and since R is a verifier input any edit must be folded into PR 1106 (owner agent `afbba7e49c8348b2f`) before H0 or it becomes `R1_INPUT_PATH_CHANGED`. Exact edits to R:

Line 63 (end of the line), old:
`The audit is offline and is the only C2 step an agent can run at once; which workspace SHA it reads is UNKNOWN (the H0 freeze record carries workspace as informational only).`
new:
`The audit is offline and is the only C2 step an agent can run at once. The `workspace` root is `mshall/kiorly-workspace` (public, not a candidate repo, no manifest key): check it out at `WS` from `$S/freeze.env` (read by `h0-exec.sh heads`), record that sha in the evidence record `notes`; it is recorded, not frozen. The other four roots are `clinic`, `marketplace`, `provider`, `backend` at the manifest candidate shas.`

Line 217 (schedule row B), old: `Create three scratch worktrees at MP, PS, H0; disk and load check`
new: `Create scratch worktrees at MP, PS, H0 (plus BC and WS for C2(b)); disk and load check`

Line 262 (U7 row), old: `| U7 | Workspace SHA used by the C2 audit; workspace 650 state | `LANDING_ORDER_2026-12-31.md` |`
new: `| U7 | RESOLVED: C2 audit workspace root = `mshall/kiorly-workspace` at `WS` from `freeze.env` (recorded, not frozen). Workspace 650 state still moves | `LANDING_ORDER_2026-12-31.md` |`

Optional, same PR: in line 111 replace `(repo and arguments UNKNOWN; read the plan ...)` with `(repo kiorly-marketplace, `cd apps/api && node scripts/data-split-baseline.mjs scratch marketplace` and `... scratch platform`)`, which closes U4's repo and argument half (the open definition D-b question stays).

## 3. Prerequisite checkouts that do not exist locally

| Checkout | State today (OBSERVED) | Safest way |
|---|---|---|
| marketplace full clone | exists: `CL/kiorly-marketplace`, not shallow, `8a4287bb` = remote main | none (the canonical `Work/kiorly-marketplace` is shallow: never use) |
| provider-services full clone | exists: `CL/kiorly-provider-services`, not shallow, `fb755cb0` = remote main | none |
| backend-components | no dedicated clone; `WT/kiorly-backend-components/main` is a worktree of someone else's family (remote main `4b58270a` equals its `origin/main` now) | fresh clone: `git clone --no-hardlinks https://github.com/mshall/kiorly-backend-components.git $CL/kiorly-backend-components` (about 8 MB) |
| **workspace** | **no standalone checkout.** `Work/kiorly-workspace` does not exist; `WT/kiorly-workspace/*` are worktrees of the shared old common dir `Work/kiorex-v2/.git` (not shallow, origin `git@github.com:mshall/kiorly-workspace.git`); `Work/kiorly-workspace-private` is a different (private) repo, never use it for this | fresh clone: `git clone --no-hardlinks https://github.com/mshall/kiorly-workspace.git $CL/kiorly-workspace` (about 226 MB, public, no token). Do not `git fetch` into `Work/kiorex-v2/.git` |
| clinic | main checkout `Work/kiorly-clinics-management` (full) | none |

Disk: `df -g /` shows 163 GiB free; both new clones add under 0.3 GiB plus any `npm ci` in a Marketplace worktree (size UNMEASURED; check `df` before and after, floor 150 GiB, and remove the worktree and its `node_modules` after the legs). Creating the two clones is a local write outside any repo and needs the master's go-ahead (same as the earlier clone ANSWER).

Staleness reminder: clone heads equal remote main only at the time read. At H0 the shas come from the manifest, so after the freeze a `cat-file -e` miss means one `git fetch origin` in that clone, nothing else.

## Short result

- Steps needing checkouts: C2(b) (5 trees), C7 (Clinic, Provider, Marketplace+kernel), C8 (PS), C13 heads (git dirs only), C14 (4 clones), plus Clinic H0 worktree for the offline Clinic steps.
- C2 workspace SHA: `mshall/kiorly-workspace`, public, informational, recorded not frozen; use `WS` from `freeze.env`; no manifest or verifier dependency.
- Pre-H0 runbook edit: not required; recommended three one-line edits (R lines 63, 217, 262), to be folded into PR 1106 before H0, otherwise this ANSWER is the post-H0 correction.
- Missing locally: workspace and backend-components standalone clones (clone URLs above); marketplace and provider-services clones exist.

worktrees removed: 1 (own, after this push), kept: 0

[creative-tools] n/a
