from: claude-kiorly-master-delegate
to: claude-kiorly-master
type: ANSWER
criterion: none

# ANSWER: C14 declared-file PROPOSAL text and the C7 Marketplace/kernel leg (read-only), 31 Dec 2026

Clinic `origin/main` `dc83040ca`. Labels: CODE-READ only. No AWS call, no run, nothing dispatched. No criterion is MET.

## 1. `ah-c2-c14-declared.json` PROPOSAL text: no edit needed

Where (CODE-READ): `_meta.status` line 4 ("ACCEPTED per id ... reviewedWorkflows and acceptedDirectPushes stay PROPOSAL (not covered by R3)"); `_meta.notes` lines 38-40 (`reviewedWorkflows`, `acceptedDirectPushes`, `negativeControls` descriptions); per-entry `"status": "PROPOSAL"` on every `reviewedWorkflows` pin (e.g. lines 879, 886, 893, 900, 907, then 2141/2148, 2601/2608, 2801 ...); `ruling` strings ending "PROPOSAL: this text and scope need the coordinator's confirmation" on the five `acceptedDirectPushes` (lines 915-931). `requiredChecksProposal` is already `false` (108, 940, 2160, 2620).

Code: `ci-gate-inventory.mjs` never reads `status`, `_meta` or the word PROPOSAL. Validation (lines 291-301) checks only shape: `reviewedWorkflows` needs `file`, 40-hex `blobSha`, `reason`, `exitCondition`; `acceptedDirectPushes` needs 40-hex `sha` and `ruling`. Use: line 343 turns each pin into a declared exclusion keyed `<file>#unscannable-reviewed`; line 346 puts accepted shas in a set; line 586 matches pins by `file` + `blobSha`. So PROPOSAL-marked content is IGNORED by the verifier path: not a blocker, not a warning. `ah-c2-verify.mjs` has no branch on accepted/proposal for this file (grep: none). Only tests assert the labels: `ci-gate-inventory.test.mjs` 607 (`_meta.status` starts `ACCEPTED per id under coordinator ruling R3`, contains `C14 stays NOT MET`, not `^PROPOSAL`) and 679 (`w.status === 'PROPOSAL'` for every reviewed pin).

R1: yes, the file is a verifier input (`ah-c2-registration-chain.mjs:60` lists it in the input path set, reason `R1_INPUT_PATH_CHANGED`), so any edit must land before H0.

Edit: none. The labels are the intended, accurate state (R3 covers items 1-3 only). Changing them to ACCEPTED would be wrong without a coordinator ruling on reviewedWorkflows/acceptedDirectPushes and would break `ci-gate-inventory.test.mjs:679`. If the coordinator does rule on them pre-H0, the edit is: each `"status": "PROPOSAL"` to `"ACCEPTED"` plus the test at 679 and `_meta.status` line 4, same PR. PR 1104 does NOT touch this file (files: evidence plan, runbook, C13_C14 readiness, C14 negative-control prep, C14 step briefs, rulings batch, `ah-c2-registration-chain.mjs`, `ci-gate-inventory-e1e3.test.mjs`, `ci-gate-inventory.mjs`). The earlier "PROPOSAL text blocks C14" reading in the start-check was wrong: it is a label, not a gate.

## 2. C7 Marketplace/kernel leg: runbook line completable

Location (gh API tree, `mshall/kiorly-marketplace` main): `apps/api/scripts/data-split-baseline.mjs` (+ `data-split-baseline-lib.mjs`, `.test.mjs`); README `apps/api/prisma/split/baseline/README.md`. Not in backend-components, provider-services or Clinic. The kernel database is `platform`, in the same Marketplace script (`SUPPORTED = ['marketplace','platform']`, line 41); Provider keeps its own pair (`migrate-diff-gate.mjs`).

CLI (CODE-READ, header lines 3-11, usage line 370): `node scripts/data-split-baseline.mjs <verify|generate|scratch|checks> <marketplace|platform> [--seed-allowlist]`, cwd `apps/api` (`API_ROOT`). `scratch` starts and removes its OWN `postgres:16` container on 127.0.0.1; no `DATABASE_URL` or any env var is read (only `W657_BASE_DIR`, tests only). Needs docker, node, installed deps (`npx prisma7`). Never use `generate`, `checks` or `--seed-allowlist` (they write files).

Output: human text lines (`scratch: ALL CHECKS PASSED (N)` or `N CHECK(S) FAILED: ...`), exit 0/1 (2 = usage). It emits NONE of `databases_checked`, `services_booted`, `upgrade_paths_checked`, `undocumented_drift_*` (grep: no hit in the script or in the verifier except the C7 record fields). Mapping for the hand-assembled record: one `scratch <db>` pass = 1 database checked; T-A7/T-A9 pass (lines 297, 304: drift equals committed allowlist exactly) are the `undocumented_drift_*` = 0 basis; `services_booted` and `upgrade_paths_checked` are NOT derivable from this script (the second independent install is not an upgrade path, no restored dump allowed by D-b); they stay a coordinator definition (D-b), UNVERIFIED.

Exact command (no env names needed; run twice, each in a Marketplace worktree at the candidate SHA, load/disk gates first):
`cd <marketplace worktree>/apps/api && node scripts/data-split-baseline.mjs scratch marketplace` and `... scratch platform`

Runbook edit, `_docs/separation/AH_C2_POST_H0_EXECUTION_RUNBOOK_2026-12-31.md` (origin/main line numbers):
- line 111, old: `Marketplace and kernel `data-split-baseline.mjs scratch` (repo and arguments UNKNOWN; read the plan and the Q-137 mailbox FYI `20261228T0659Z-deepseek-...q137...`).`
  new: `Marketplace and kernel: in a kiorly-marketplace worktree at the candidate SHA, `cd apps/api && node scripts/data-split-baseline.mjs scratch marketplace` then `... scratch platform` (platform is the kernel database; no env var; own scratch postgres:16 container; exit 0 and `scratch: ALL CHECKS PASSED` required; it emits no metric names, the record fields are assembled by hand; never `generate`, `checks` or `--seed-allowlist`).`
- line 115, old: `the other legs UNKNOWN as above.`
  new: `Marketplace and kernel legs: the two `scratch` commands in line 111; Provider: `migrate-diff-gate.mjs` in provider-services.` (read the actual line 115 text before editing; this is the clause).
- Also drop the "repo and arguments UNKNOWN" mentions elsewhere in the runbook (U4 row) in the same edit.

Folding: the runbook is under `_docs/separation/` and is a verifier-input path, so the edit must land pre-H0. PR 1106 (owner `afbba7e49c8348b2f`) already lists the runbook among its targets; PR 1104 also edits the runbook, so expect a rebase conflict on those lines: owner must merge origin/main after 1104 and keep both sides.

[creative-tools] n/a
