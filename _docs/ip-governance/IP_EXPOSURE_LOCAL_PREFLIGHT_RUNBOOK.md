# IP-exposure local preflight runbook (Layer 1, Q-431 P3)

Status: **PREPARED / HELD** for H0/R10 scheduling (trigger-path work: `scripts/ci/**`); the `.githooks/pre-push` wiring is additionally **HELD** per D5 (coordinator ruling `20261229T1523Z`, interim option (b)) until the holder setup is distributed. Design: `_docs/ip-governance/IP_EXPOSURE_THREE_LAYER_ENFORCEMENT_DESIGN_2026-12-29.md` section 6.

Layer 1 is an **author-side early check**. It is not a trust boundary and its CLEAN is **not** Layer 2 evidence. Only a trusted `workflow_dispatch` run on `main` produces accepted pre-merge evidence (Layer 2, Q-431 P4); merge gating and post-merge verification are P4/P5.

## What it does

`node scripts/ci/ip-preflight.mjs [--base <ref|sha>] [--worktree] [--pr <n>] [--json] [--quiet]`

1. Resolves the base (default `origin/main`) and candidate to full commit SHAs and computes the merge-base. A stale or unresolvable base is an error, never an empty diff.
2. Reads the **base commit's** `scripts/ci/ip-impact.mjs` and `scripts/ci/ip-impact-rules.json` (never the candidate's copy) and classifies the diff. The self-protecting floor is hard-coded in the evaluator.
3. **Unaffected** (complete diff, no floor/path/content rule match) → `IP-PREFLIGHT: NOT_AFFECTED`, exit 0. No scan runs and no private list is needed.
4. **Affected** → uses the existing shared gate from a local `kiorly-ui-components` checkout, the private list from the environment, and the base commit's baseline. The candidate is materialised into a private 0700 temporary worktree; candidate code is **never executed** (`npm`/installs/network are not used). Changed tracked `.tgz` files are additionally passed to the gate with `--tarball`.
5. Prints only opaque ids/redacted paths; it never prints the private list, never copies it into the repo and never writes it to a cache or log.

## Prerequisites (holders only)

| Variable | Purpose |
|---|---|
| `KIORLY_IP_GATE_PATH` | Path to the existing `scripts/ip-exposure-gate.mjs` in a local `kiorly-ui-components` checkout (or set `KIORLY_IP_UI_COMPONENTS_DIR` to that checkout). No scanner copy is vendored in Clinic. |
| `KIORLY_IP_DENYLIST_FILE` | Path to the private denylist file outside the repository. Env only; never commit it. |
| `origin/main` | Fresh base ref (`git fetch origin main`). |

The expected gate pin comes from the base workflow's `uses:` line for the shared gate action. The local gate file must match the pinned blob; a mismatch is `NOT_VERIFIED (gate-pin-mismatch)`. If the pin or the local UI checkout is not available, the pin is reported `unverified`. With `--require-pin` (used by the pre-push hook, IR 1458Z) an absent or unverifiable pin is `NOT_VERIFIED (gate-pin-absent | gate-pin-unverified)` instead.

## Verdicts and exit codes

| Verdict | Exit | Meaning / action |
|---|---|---|
| `NOT_AFFECTED` | 0 | Complete base-rules diff with no rule match; no scan performed. |
| `CLEAN` | 0 | Affected, list + shared gate + base baseline available, and the gate clean. Shows candidate tree SHA, base SHA, gate pin and rules digest. |
| `FINDING` | 1 | Affected and the gate reports a content or structural finding (opaque ids/redacted paths only). Fix before pushing. |
| `NOT_VERIFIED` | 3 | Affected, but list/gate/baseline/pin/rules/diff is unavailable or invalid (reason code printed). **Not** a pass: do not claim preflight clean; get the private file or rely on Layer 2. |
| usage/config error | 2 | Bad arguments or not inside a git repository. |

Reason codes: `base-unresolved`, `pr-fetch-failed`, `head-unresolved`, `diff-unreadable`, `empty-diff`, `policy-unavailable`, `rules-unreadable`, `gate-unavailable`, `gate-pin-mismatch`, `gate-pin-absent`, `gate-pin-unverified`, `sparse-checkout`, `candidate-incomplete`, `list-unavailable`, `list-empty`, `list-unreadable`, `baseline-unavailable`, `baseline-invalid`, `baseline-growth-refused`, `worktree-error`, `gate-error`. The word "passed" is never printed without `CLEAN`.

## Usage

```bash
# Before a PR push (recommended)
KIORLY_IP_UI_COMPONENTS_DIR=/path/to/kiorly-ui-components \
KIORLY_IP_DENYLIST_FILE=/private/path/denylist.txt \
node scripts/ci/ip-preflight.mjs --base origin/main

# Pre-commit / pre-push check including staged, unstaged and untracked files
node scripts/ci/ip-preflight.mjs --base origin/main --worktree

# Coordinator pre-check of a PR head (fetches origin pull/<n>/head)
node scripts/ci/ip-preflight.mjs --base origin/main --pr 123

# Machine-readable output (JSON)
node scripts/ci/ip-preflight.mjs --base origin/main --json
```

## Baselines

- Pass/fail on new content uses the **base** commit's `.github/ip-exposure-baseline.json`; editing the baseline in a candidate cannot exempt a new or grown match.
- A candidate baseline must be byte-identical or a **strict shrink** (no new keys, no higher counts) of the base baseline. Growth is refused (`baseline-growth-refused`); if a candidate shrink is accepted by the base baseline, the candidate tree must also pass with the candidate baseline (so it cannot pass locally and fail post-merge).
- Regenerating or raising the baseline is founder/coordinator class; agents do not raise it.

## Direct-push hook — L1 entrypoint SHIPPED as a script; `.githooks/pre-push` wiring HELD (D5 interim option (b))

Coordinator ruling `20261229T1523Z` (D5 interim option (b)): **`.githooks/pre-push` is kept out of `main`** until the holder setup is distributed, so this slice does not change the tracked hook; `bash scripts/install-git-hooks.sh` does not install any IP behaviour yet. The prepared L1 hook entrypoint is shipped and tested as **`scripts/ci/ip-preflight-hook.sh`**: run it with the staged pre-push refs file as its first argument (as the hook will) or piped on stdin. It acts only when the pushed remote ref is `refs/heads/main` and the pushed SHA is not a zero deletion (feature-branch pushes and main deletions exit 0; the existing main-push guard owns those rules). It is meant to run in the hook **after** the existing main-push guard and mailbox key scan.

**Activation (held follow-up, only after D5 holder setup is distributed):** add this call to `.githooks/pre-push` after the mailbox key scan (the block that currently starts with `# Q-431 P3 (V22.5-D2)` in the old draft) and update the `scripts/install-git-hooks.sh` message:

```bash
if [[ -f "$_q049_root/scripts/ci/ip-preflight-hook.sh" ]]; then
  bash "$_q049_root/scripts/ci/ip-preflight-hook.sh" "$_q049_refs_file" || exit 1
elif [[ -f "${_q049_root}/package.json" ]]; then
  echo "pre-push REFUSED: scripts/ci/ip-preflight-hook.sh is missing; the IP preflight cannot be skipped in a repo checkout." >&2; exit 1
fi
```

**Holder setup required before activation:** `KIORLY_IP_DENYLIST_FILE` (private list path, env only) and `KIORLY_IP_GATE_PATH` (or `KIORLY_IP_UI_COMPONENTS_DIR`) pointing at a **pinned** shared-gate checkout whose `scripts/ip-exposure-gate.mjs` matches the base workflow pin. Without them an affected direct push to `main` (including docs/mailbox pushes under the `_docs/**` floor) is `NOT_VERIFIED` and refused; holder-less agents use the PR route (Layer 2).

Entrypoint behaviour (all tested against `scripts/ci/ip-preflight-hook.sh`):

- Unaffected docs push (for example a root-level `*.md` note): allowed with no private list.
- Affected push without a private list or gate: `NOT_VERIFIED` → the entrypoint **refuses** the push. The documented exception for a holder-less agent is to route the change through a PR (Layer 2), not to bypass. `git push --no-verify` defeats any client hook; that is a stated limit covered by Layer 2/Layer 3.
- `SKIP_IP_PREFLIGHT=1` is **not** a default and is not a routine bypass: if a pilot exception is needed it is explicit and logged on stderr, and is removed before rollout.
- The diff base is fixed to `origin/main` and the pushed commit must equal local `HEAD`; there is no environment override that can narrow the base or skip the HEAD check (IR 1200Z blocker 2).
- A missing `scripts/ci/ip-preflight.mjs` in a repo checkout refuses a main push (fail closed); in a minimal fixture without `package.json` the check is noted and skipped.
- Gate paths (`KIORLY_IP_GATE_PATH` / `KIORLY_IP_UI_COMPONENTS_DIR`) are canonicalized with `realpath`, and gate exit 0 counts as `CLEAN` only when the gate prints its `ip-exposure-gate: clean (…)` summary; empty, unrecognised or skipped-scan exit-0 stdout is `NOT_VERIFIED` (IR 1200Z blocker 1).
- The entrypoint passes `--require-pin`: the gate pin must be present and **matched** against the local gate checkout, so a stand-in or stale gate whose pin cannot be checked is `NOT_VERIFIED` and refuses the push (IR 1458Z non-blocking note).
- **Sparse checkouts (IR 1458Z blocker):** a new worktree inherits sparse settings, and the shared gate lists tracked files but skips ones absent from disk while still counting them. Every temporary candidate tree is therefore made FULL before a scan (`git -C <candidate> sparse-checkout disable`, which is per-worktree only when `extensions.worktreeConfig` is on; without it the preflight refuses rather than change shared config), and any tracked entry still skip-worktree or missing after materialisation is `NOT_VERIFIED (sparse-checkout | candidate-incomplete)`, never `CLEAN`. `--worktree` mode also materialises a skip-worktree (out-of-cone) changed path from its index blob — it is not a deletion. The source checkout and its sparse settings are left unchanged.

## What this runbook does not claim

- L1 does not gate merges or prove the remote tree is clean; L2/L3 do.
- A candidate can simply not run L1; that bypass is handled by L2/L3, not by trusting L1.
- Direct-push L1 scans the **final tree only**: content added and then removed in earlier pushed commits still reaches public history unnoticed (IR 1226Z non-blocking note; L2/L3 are the trust boundary).
- `--worktree` mode runs the same pinned diff config/options and byte-safe path checks as the commit-range mode (IR 1226Z).
- `--worktree` mode evaluates BOTH the working-tree candidate and the staged (index) candidate, because the next plain commit publishes the index: a clean worktree over a dirty index is a FINDING, never CLEAN/NOT_AFFECTED (IR 1300Z).
- Pixel text in images and compressed content outside changed `.tgz` scans remain outside the scanner's limits (design section 12.2).
