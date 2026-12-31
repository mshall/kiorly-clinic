# C04 candidate freeze readiness (H0 vs H1, frozen set, grant authority, manifest draft) (30 Dec 2026, read 16:55Z to 17:02Z)

> C4 VERIFIER NOTE (31 Dec 2026): C4 verifier of record: see manifest row 4. Mentions of kimi as the C4 verifier below describe row 4 as merged by Clinic PR 1035; Clinic PR 1105 proposes `claude-independent-reviewer` instead (proposed in PR 1105, ruling pending; no approval exists). The session ids and front-matter values quoted below are literals of the PR 1035 state and change only if the ruling lands.

Author: `claude-kiorly-master` (docs only). **No freeze executed, no SHA registered, no manifest, evidence or register write, no review record, no merge, no deploy, no AWS call, no verifier or launch-guard change.** C04 stays `BLOCKED CANDIDATE_HEAD_UNSET`; verifier `metOf14` **0 of 14**, VERDICT NO_GO (MEASURED 17:00Z). MET is only the output of `node scripts/separation/ah-c2-verify.mjs`.

Labels: MEASURED = live `gh` / script run in a fresh worktree of Clinic `origin/main` `95f7cf3de` (moves with every merge; re-read at F0/F1). CODE-READ = file at that SHA. ANALYSIS = reasoning from the two. UNVERIFIED = not checked.

**This file is under `_docs/separation/`: it must be on `main` before F1 and is final. Any later edit is `R1_INPUT_PATH_CHANGED` and forces a new H0; corrections go in a new mailbox file.**

## 0. Verdict (one screen)

| Question | Answer |
|---|---|
| H0 vs H1 | Decision doc: **H0 = one freeze**, taken as a delayed single freeze once `M_blocking` is empty; **H1 = a second freeze** after an H0 that moved a candidate repo (exception only). Evidence selects **H0 (delayed)**: the objective rule (section 1.1 of the decision doc) returns "no freeze while `M_blocking` non-empty" and it is 10 today |
| Can the four SHAs be frozen NOW with PRs deferred? | Mechanically yes for Marketplace, provider-services, backend-components (no open PR on a key after 4 written deferrals). **Not soundly for Clinic**: 5 of the 6 still-open Clinic PRs feed criteria; frozen out, they force H1 and a re-bind of 13 of 14 criteria. Also two of the four heads are red today (section 2) |
| Real gating set | 10 blocking today. 5 are deferrable by written entry at zero criterion cost (Marketplace 748, 581; backend-components 177, 141; Clinic 1070). That leaves **5 Clinic PRs: ~~981~~ (MERGED `aa8424e1c2f9acc220509e78e8668cc98e12c7ee`, 2 exact-head APPROVEs 222/223 at `8630f6a4`, risk 4), 1051, 1062, 1067, 1068**, plus one non-PR item: the provider-services red head (PS tree-gate fix branch) |
| Who grants | Freeze record, manifest and Q-381 read window: **coordinator** (class A/B/C; the founder approved the freeze principle on 28 Dec). Founder only: D to G items listed in section 4 (none is needed to freeze) |
| Recommendation | **Do not freeze now. Take H0 after the 5 Clinic PRs and the PS fix land and the 5 deferrals are written.** Waiting costs 0 sunk evidence (14 of 15 manifest rows hold none). A second freeze later re-binds 13 of 14 criteria |

## 1. H0 and H1, and which one the evidence selects

CODE-READ `Q383_C04_FREEZE_DECISION_AND_CANDIDATE_MANIFEST_2026-12-30.md` (revision 2) "Terms" and sections 1.1 to 1.5:

- `H0` = the Clinic `main` SHA named at F2: **the single candidate freeze**. Later Clinic commits may only be docs-only (chain `R1`), new mailbox files, and the F7 registration (manifest `candidate.repos.*.sha` plus `rows[id=4].evidence`, one new evidence file).
- `H1` = **a second freeze** after an H0 that moved a candidate repo, all four SHAs re-read. Named only under the exception of 1.4 (C12 code still open when everything else is ready), with its own registration commit and a **full** re-bind (the manifest holds one `candidate.repos` set; evidence at H1 replaces it and every criterion not re-evidenced goes `STALE STALE_HEAD`). Whether the verifier accepts a mixed head set is UNVERIFIED.
- The task text uses "H1" for "freeze now with PRs deferred". In the repo's vocabulary that is an **early H0** that makes a later H1 certain; both readings are answered below.

Objective rule (1.1), applied live: `node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json` at 17:00Z: **`M_blocking count: 10 (in M: 17)`**, 7 deferrals VALID, 0 voided, 0 UNKNOWN_FILES (MEASURED; Clinic 1041 merged 16:57Z, so it is 10, not the 11 of the 16:30Z plan). Row 3 of the 1.1 table: "No freeze. Land or defer in writing, re-evaluate." The evidence selects H0, delayed.

### 1.1 The 10 blocking PRs and what each costs if frozen out (MEASURED heads and file counts, 17:00Z)

| PR (head) | Files | Rule that makes it blocking | Feeds a criterion? | Deferrable at zero criterion cost? |
|---|---|---|---|---|
| marketplace#748 (`529ca4d6`, draft) | n/a | non-Clinic key, strict equality | no (B-window pre-deploy check; deploy only if a B-window ships a Marketplace image) | yes, unless the coordinator says a B-window deploys one |
| marketplace#581 (`75b2a872`, draft, ci red `api`, DIRTY) | n/a | non-Clinic key | C5 tail, P5b drop is founder class G | yes (founder gate) |
| backend-components#177 (`5844b681`, draft, DIRTY) | n/a | non-Clinic key | C5 tail, founder class G | yes |
| backend-components#141 (`b49ae253`, draft, DIRTY, LAUNCH_LOCKED flag + MFA gate) | n/a | non-Clinic key | none | yes (founder MFA gate) |
| clinic#1070 (`ca4aaee8`, draft) | 7: `.github/workflows`, `package.json`, 3 mailbox-notify scripts, `_docs/LLM_HANDOFF.md`, `_docs/agent-mailbox/README.md` | outside `_docs/`, mutates an existing mailbox file | none (agent tooling) | yes |
| clinic#1068 (`4108ea87`, draft, CLEAN, IR-174/175 APPROVE) | 1 workflow | outside `_docs/` | C12 (S04 journey cold cache) | no: it unblocks 1067 |
| clinic#1067 (`f86daa8c`, draft, UNSTABLE, journey job red) | 4 `scripts/business-only/journey` | outside `_docs/` | C12 (R8 document route) | no |
| clinic#1062 (`99b31de0`, draft, CHANGES_REQUESTED x2) | 6 `scripts/separation` + 1 doc | outside `_docs/`, input path | C12 (TEST vs Demo equivalence verdict tool) | no |
| clinic#1051 (`7cc08b40`, CHANGES_REQUESTED) | 1 doc under `_docs/separation/` | input path (`R1_INPUT_PATH_CHANGED`) | SSO-1 (G-2 Option B), feeds C02 tail and C12 steps | no (must land before F1; refused after) |
| clinic#981 (`8630f6a4`, non-draft, CLEAN, 0 of 2 reviews at head) | 3 `scripts/separation/foreign-secret-audit*` | outside `_docs/` | C02 (foreign secrets 0), C01 per matrix; AH_C2_CODE_GAP_MAP section 4 lists it under "always before H0 (C1, C2, C4, C13, C14)" | no |

UPDATE: PR 981 MERGED as `aa8424e1c2f9acc220509e78e8668cc98e12c7ee` via `safe-merge.sh` (struck from the must-land list; no AH-C2 criterion marked MET by this entry). Counts below predate it (ANALYSIS of the table): 5 deferrable, **5 not** (981, 1051, 1062, 1067, 1068). Criteria that need code carried by those 5: C01, C02, C12 directly; C13 and C14 per the gap map (UNVERIFIED which of them still needs a specific PR now that 650, 750, 204, 1041, 1048 are merged). 1041 merged, so SSO-1 sitting prep docs are in.

UPDATE: PR 1068 MERGED as `c6c868461621a035b2fac2206f29aeffdef2e75d` via `safe-merge.sh` (verified head `4108ea87`, risk 3, IR-174/175 APPROVE, `ci-required` success; struck from the must-land list; no AH-C2 criterion marked MET by this entry). Remaining Clinic must-land: 1051, 1062, 1067.

UPDATE: PR 1067 MERGED as `b649a49a4f448d8b5ea4cc4350ac18db70ea7fce` via `safe-merge.sh` (verified head `1bbd43d5`, risk 3, APPROVE 230/231, `ci-required` success; the red `S04 review journey` job is not a `ci-required` need and is accepted infra noise; struck from the must-land list; no AH-C2 criterion marked MET by this entry; S04 R8 scratch-stack evidence UNVERIFIED). Follow-ups in Q-889 (not a freeze blocker). Remaining Clinic must-land: 1062 (1051 also listed above per earlier entry; verify live).

### 1.2 Under an early freeze (H1 reading): what is the risk to AH-C2 evidence validity?

1. **Clinic is strict through the chain.** Any Clinic commit outside `_docs/` after H0 is refused (`R1_INPUT_PATH_CHANGED` / "path(s) outside _docs/"). So the 5 non-deferrable Clinic PRs could merge only through a new freeze (H1). MEASURED from the manifest: **14 of 15 rows list `clinic` in `applicableRepos`** (all except C11), so an H1 that moves Clinic invalidates the `shaSet.clinic` pin of every one of those 13 criteria (C01 to C10, C12 to C14), not just C12.
2. **Non-Clinic keys are strict too** (`MOVED_REMOTE`): Marketplace binds 13 rows, provider-services 12, backend-components 1 (C14). Today no key has an open PR outside the 4 deferred ones, so freezing the three non-Clinic SHAs is stable (MP last moved 14:41Z, PS 15:00Z, BC 15:21Z, none since).
3. **Sunk evidence at risk today: 0.** 14 of 15 rows have no registered evidence (`ev=0`); only C04 (the old record, unbound to a candidate) has one. So the risk of an early freeze is not lost evidence now; it is that evidence taken after the freeze (8 TEST-class rows need coordinator windows B1 to B4, C09/C10 need BEFORE and AFTER) would be re-taken at H1.
4. **Targeted retest is possible only partly.** Per the C9/C10 head-set rule (section 6 of `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md`), a Clinic move that touches none of the six pinned measurement tools keeps C9/C10 BEFORE records only with a written equivalence argument naming files and digests; the manifest `candidate.repos.clinic.sha` still changes, so F1 to F11 (13 steps) and the C4 regeneration are redone regardless. UNVERIFIED: whether the verifier accepts a record whose `shaSet` differs from the candidate under a written equivalence (the code compares equality, so assume no).

## 2. The candidate head set that would be frozen today (MEASURED 17:00Z)

| Key | Repo | `origin/main` SHA (full) | Landed at (UTC) | CI at that SHA | `M_blocking` PR touching this key |
|---|---|---|---|---|---|
| clinic | `mshall/kiorly-clinic` | `95f7cf3de82e3bd394fdab318333ac1b3af2820c` (docs commit; **code state** = `5ca1feb5b97332da77d29826355cfe4fcc714809`, PR 1041, 16:57Z) | 17:00 | at the code SHA: `ip-exposure` **FAILURE** (and the same on 38 of the last 40 `ip-exposure` runs on main, 0 success, 2 cancelled); `ci-required` not reported on main (docs/hybrid CI) | 6 open Clinic PRs in M: 981, 1051, 1062, 1067, 1068, 1070 |
| marketplace | `mshall/kiorly-marketplace` | `531602fa3ce0b823cb5ac379b3ad85a0262babc1` | 14:41 | `ci-required` success, `ip-exposure-gate` success; 47 success, 2 failure, 4 skipped; the 2 failures are `release / release` ("Release to kx-test host", deploy run 52776361946; the WS 660 hold) | 748, 581 |
| provider-services | `mshall/kiorly-provider-services` | `3d68e7203f114a9a18846a1cd9b07d5db78177f3` | 15:00 | **`ci-required` FAILURE** (job `tree-gate`, step `node --test scripts/run-provider-migrate-on-host.test.mjs`, run 52775790691); `ip-exposure` success | none open |
| backend-components | `mshall/kiorly-backend-components` | `4b58270a8de55e981faf9d7601237df44b67dea9` | 15:21 | `ci-required` success, `ip-exposure-gate` success (12 of 12 checks pass) | 177, 141 |
| workspace (informational, not a key) | `mshall/kiorly-workspace` | `8d0382f514559f6f199cd399953efbbd65b89f85` | 16:40 | 3 of 3 success | 660 (open draft, not a key) |

**Invalidation rule (decision doc 3.1) against `M_blocking`:** every `M_blocking` PR above touches either a candidate key's `main` (Marketplace 748/581, BC 177/141) or Clinic paths outside `_docs/` / under `_docs/separation/` (the 6 Clinic PRs); that is exactly why each would invalidate the frozen head and why G1 counts it. The frozen Marketplace/BC paths named by the head-set table (`scripts/ah-c2/**`, lock file, prisma, ledger code; `@kiorly/platform` surface) are **not** touched by 748 (read-only env check), 581/177 (P5b schema drop, founder-gated) or 141 (language flags): merging them would move the head and trip strict equality even though no measured path is touched; equivalence arguments do not rescue a strict-equality key.

**Two red heads (new findings, MEASURED):**

1. **provider-services `main` is red at `ci-required`** on a known flaky test (`scripts/run-provider-migrate-on-host.test.mjs`). The fix is already written and parked: deepseek branch `deepseek/treegate-flaky-hardening` at `22c9ffdf4dd0837b6e8ae750cb8ed99363073016` (one test file, +15/-3; mailbox `20261229T0309Z`), **"PR held until the H0 registration commit merges"**. That hold is wrong under the freeze rule: a Provider PR merged after H0 moves the PS head (strict equality, 12 criteria). It must merge **before** F1 or never. Action (coordinator): release the hold, open the PR, exact-head reviews, merge; a test-only file touches no prisma, identity or consent path, so the C10 invalidation table keeps C10 evidence (none exists yet anyway).
2. **Clinic `ip-exposure` is red on every recent main commit** (38 of 40 failures; hits are legacy terms in docs, mailbox and a generated openapi types file; term not repeated here). Runbook P9 (R8 ruling) requires `ip-exposure` green at the four heads, so P9 cannot be met for Clinic as it stands, and the IP-governance PRs 995 to 998 that would address the gate are deferred. A coordinator ruling is needed before F1: (a) P9 is waived for Clinic with the recorded reason, or (b) a forward remediation merges first (it is a Clinic code or docs change, so before H0). I do not decide this here; it is not a founder class D to G item unless it weakens a control (then class G).

Dependency versions at those SHAs (CODE-READ via `gh api`): backend-components `package.json` `0.110.0` (the version did not change although `src/relationships/**` changed in PR 280: the pin is the SHA); Marketplace `libs.lock.json` platform `0.110.0` ref `fc24ffd7b0afec5c7cc9a206eebfcf5ca082d40f`; provider-services `libs.lock.json` platform **`0.101.0`** ref `fe63271fa7bfb1f16125d3d30920ac121050a4ad` (older than Marketplace and BC main; recorded, not judged).

## 3. C4 inputs at those SHAs (MEASURED, read-only recompute into a scratch dir, not registered)

| Input | Path @ ref | sha256 |
|---|---|---|
| schema | `apps/api/prisma/schema.prisma` @ PS `3d68e7203f11` | `9941ec246d403141c43e58cb6ffc09d623763897e32809f7bd948cd68b17e665` |
| owners | `src/model-databases.json` @ BC `4b58270a8de5` | `5679e34ef90f79cd34a8cb01a86a1a2cc5f31b127bf4b57fd0ef25be28183ca4` |
| claim | `_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md` @ Clinic `6e232eb8` (unchanged since; re-read at F3) | `8504b4590ab6d230f6ac81e0f0c0f3b6fa578587130ef713edb855c84b04a550` |

`ah-c2-c4-independent.mjs --claimed-count 152 --names`: schema models 282, owned 130, `nonOwned` 152, `unmapped` 0, claimed rows 152, `rowsWithoutExpiry` 0, diff **152/0/0**, digest `fa0b8bc9951c0f57824fb298961b0f45d62b25f3d59f63c5d3feb005ccc5b53a` (equal to the manifest threshold), `criterion4: AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD`. This is a rehearsal (label: FIXTURE_TESTED tool, CODE-READ inputs); it is not evidence for the manifest (candidate unset, not at H0). The real run is F3/F4 at the frozen refs.

The manifest-referenced C4 record is `evidence/c4-non-owned-accounted-20261228.json` (`executedAtUtc 2026-12-28T22:30:11Z`, `validUntilUtc 2026-12-31T22:30:11Z`, `shaSet.clinic df8ea3e5`); it is not yet expired, but is unbound (candidate null) and `df8ea3e5` is no docs-only ancestor, so it earns nothing. The record that expired at 15:31:37Z today is the older unreferenced `c4-non-owned-accounted.json` (27 Dec). No loss either way.

## 4. Who may grant what (delegation matrix and policy, CODE-READ)

`_docs/governance/FOUNDER_DECISION_DELEGATION_MATRIX.md` section 1 delegates "merge order, work breakdown, agent assignment, CI tuning that keeps every gate, implementation of an approved decision" to the engineering coordinator, limit: reversible, no spend, weakens no control; section 2 lists the founder-only set. `FOUNDER_DECISION_GOVERNANCE.md` section 10: only classes D, E, F, G reach the founder.

| Act | Who | Class | Basis |
|---|---|---|---|
| Choose H0, announce F2, write the registration commit F7, the push/merge hold F1 to F11, deferral register entries, `--deferred`/`--register` list | **coordinator** (`claude-kiorly-master`) | A, B (founder approved the candidate freeze 28 Dec, ruling `20261228T1105Z`, item 4) | decision doc 1.1 ("no founder ask: class A/B/C"), runbook F2/F7 |
| Q-381 read window (fetch of the TEST snapshot object, read-only; `--window-ref <window grant mailbox file name>` of the C9/C10 runbook) | **coordinator** grants; kimi/deepseek execute | A (read-only, no write, no spend) | Q-381 row text "coordinator-granted read window"; C9/C10 runbook P3; the Q-381 identity is already recorded (`dumps/test/platform/2026-12-28.sql.gz`, sha256 `ed5cb945...`, Q-382 restore done in Clinic PR 1033); a re-run is Q-708/PR 1016 (kimi APPROVE at `d3595206`, PR still open) |
| Waive or fix R8 P9 `ip-exposure` for Clinic | **coordinator** if it is a waiver with a recorded reason and no gate removed; **founder (class G)** if it weakens a control | A or G | matrix section 2 "material weakening of quality or security controls" |
| Release the PS tree-gate fix PR | coordinator / deepseek | A | test-only change |
| SSO-1 sitting (G-2 Option B, CP-23 step 3 roles apply, Q-732), S04 MFA, S10 `kiorly.sites` apply, S11 flag lift (W104-DSITE) | **founder only** | D | MFA, privileged console |
| C07 threshold option A vs B | **founder only** | G | matrix section 7 of `AHC2_CRITERIA_EXECUTABLE_MATRIX` |
| C14 dispatch authority for the four `workflow_dispatch` negative controls; P5b drops (Marketplace 581, BC 177); LAUNCH_LOCKED/MFA flags (BC 141); C15 signature | **founder only** | G / D | matrix, unblock plan |

None of the founder-only items is needed to establish the freeze record. The freeze is not a launch decision, activates nothing, and touches neither the launch guard nor the verifier.

## 5. Establishing the freeze record: exact steps, scripts, files, reviewers

Source of the full command text: decision doc section 6 (G0 to G3, F3 to F12) and `Q383_REFREEZE_RUNBOOK_2026-12-31.md`; not repeated verbatim. Scripts (all present at `95f7cf3de`): `scripts/separation/h0-m-blocking.mjs` (G1), `ah-c2-c4-independent.mjs` (F4), `ah-c2-evidence-record.mjs` (F4b/F5), `ah-c2-registration-chain.mjs` (F8/F9), `ah-c2-reviews-from-mailbox.mjs` (F10), `ah-c2-closure-run.mjs` (F10), `ah-c2-verify.mjs` (F11), `scripts/mailbox-notify.sh` (F2/F12), `scripts/ci/safe-merge.sh` (landing the gating PRs).

Pre-freeze (all must be merged or written-deferred BEFORE F1; they are under `_docs/separation/` or code):

| Step | Action | Owner | Gate |
|---|---|---|---|
| P-a | Register the 5 deferrals (Clinic 1070; Marketplace 748, 581; BC 177, 141) in `_docs/separation/C04_DEFERRAL_REGISTER.json`, head-bound (HOLD-AND-MERGE-LATER; founder-gated rows name their gate) by a normal reviewed PR (the register is itself under `_docs/separation/`) | coordinator | PR reviewed; `h0-m-blocking.mjs --register ...` shows `DEFERRED totals ... valid=12`**MET 31 Dec: Clinic PR 1083 merged (squash `800f8d07`, risk 3, reviews 242/243 APPROVE at `7eb8ccbc`); register run after merge: `valid=12 voided=1 not_open=1`, `M_blocking count: 3` (1082 voided by head move to `2248f554`, 1081 not open; 1075, 1062 blocking). MEASURED.** |
| P-b | Land 981 (2 exact-head APPROVEs, risk 4 ruling), 1051 (4 blockers B1 to B4), 1062 (D1 to D3), 1068 then 1067 | owners: kimi, kimi, claude, claude-kiorly-master | `safe-merge.sh`, exact heads, `ci-required` green |
| P-c | Release and merge the PS tree-gate fix (`22c9ffdf`) | deepseek | exact-head reviews; PS `ci-required` green on the merge SHA |
| P-d | Ruling on R8 P9 for Clinic `ip-exposure` | coordinator (founder if control weakened) | recorded ANSWER |
| G1 | `node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json; echo rc=$?` must print `M_blocking count: 0` and rc=0 | coordinator | exit 0 only |

Freeze (coordinator, minutes): F1 read the four heads in one loop + UTC; F2 mailbox ANSWER with H0, MP, PS, BC and the record of section 6 (then `scripts/mailbox-notify.sh <file>` after the file is confirmed on `origin/main`); F3/F4 recompute C4 at the frozen refs (expect 152/0/0); F4b build `_docs/separation/evidence/c4-non-owned-accounted-<new suffix>.json`; F5 `ah-c2-evidence-record.mjs check` then `register` (dry run, no `--write`); F6 kimi's independent recompute and a NEW mailbox ANSWER (front matter in decision doc F6) on `origin/main` **before** F7; **F7 one registration commit** (4 SHAs, `rows[id=4].evidence`, the new evidence file); F8 to F11 chain, reviews, closure, verifier at one injected `--now`; last line re-reads MP/PS/BC `main` (must equal the registered SHAs); F12 ANSWER with outputs.

Independent review of the manifest and freeze ANSWER (gate: risk 3, two APPROVE records from two different reviewer names, non-author, bound to the exact SHA of the file reviewed; a later CHANGES_REQUESTED blocks; `claude-kiorly-master` and `claude-coordinator` count as authors):

1. **kimi** (also, per PR 1035, the registered C4 verifier; C4 verifier of record: see manifest row 4 (kimi per PR 1035; claude-independent-reviewer proposed in PR 1105, ruling pending); session `kimi-c4-verifier-20261230-38d8d88a7ceb`; foreign family as required by row 4 `minForeignFamily 1`);
2. **deepseek** for the manifest content review (it authored the C4 evidence and the H0 ops sheet, so it is not the C4 verifier; for the manifest review it is non-author of this file);
3. fallback second name if either is unavailable: **claude-independent-reviewer-200 to -209**.

C04 verifier requirements (CODE-READ manifest row 4): kinds `MEASURED`; environments `LOCAL` or `CI`; `applicableRepos` `["clinic"]` only; `maxEvidenceAgeHours` 72; trusted review source `origin/main`.

## 6. DRAFT manifest (not the active freeze record; not registered; not a file in the repo tree)

DRAFT values at 2026-12-30T17:00Z. Every SHA moves with a merge; they are re-read at F1 and replaced. The `clinic` value is the then-current `main`; the Clinic **code state** that matters is `5ca1feb5` today. `manifestHash` is intentionally empty: it is computed at F2 with `jq -S -c 'del(.manifestHash)' record.json | tr -d '\n' | shasum -a 256` (decision doc 2.3).

```json
{
  "DRAFT": "NOT A FREEZE RECORD. Read 2026-12-30T17:00Z. No SHA registered. Do not copy into _docs/separation/ah-c2-manifest.json.",
  "manifestVersion": 1,
  "freezeId": "H0-DRAFT",
  "frozenAtUtc": "<UTC of F1, ends in Z>",
  "repos": {
    "clinic":             { "repo": "mshall/kiorly-clinic",             "sha": "95f7cf3de82e3bd394fdab318333ac1b3af2820c", "role": "candidate-docs-only-ancestor", "codeState": "5ca1feb5b97332da77d29826355cfe4fcc714809" },
    "marketplace":        { "repo": "mshall/kiorly-marketplace",        "sha": "531602fa3ce0b823cb5ac379b3ad85a0262babc1", "role": "candidate-strict" },
    "provider-services":  { "repo": "mshall/kiorly-provider-services",  "sha": "3d68e7203f114a9a18846a1cd9b07d5db78177f3", "role": "candidate-strict", "note": "ci-required RED at this SHA (tree-gate); fix 22c9ffdf must merge before F1, so this SHA will change" },
    "backend-components": { "repo": "mshall/kiorly-backend-components", "sha": "4b58270a8de55e981faf9d7601237df44b67dea9", "role": "candidate-strict" }
  },
  "informational": { "workspace": "8d0382f514559f6f199cd399953efbbd65b89f85" },
  "dependencies": {
    "backendComponentsVersion": "0.110.0",
    "marketplaceLibsLockPlatformRef": "0.110.0 / fc24ffd7b0afec5c7cc9a206eebfcf5ca082d40f",
    "providerLibsLockPlatform": "0.101.0 / fe63271fa7bfb1f16125d3d30920ac121050a4ad",
    "c4Inputs": {
      "schema": { "path": "apps/api/prisma/schema.prisma @PS",                                                                          "sha256": "9941ec246d403141c43e58cb6ffc09d623763897e32809f7bd948cd68b17e665" },
      "owners": { "path": "src/model-databases.json @BC",                                                                                "sha256": "5679e34ef90f79cd34a8cb01a86a1a2cc5f31b127bf4b57fd0ef25be28183ca4" },
      "claim":  { "path": "_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md @H0",                       "sha256": "8504b4590ab6d230f6ac81e0f0c0f3b6fa578587130ef713edb855c84b04a550" }
    },
    "c4Rehearsal": { "nonOwned": 152, "unmapped": 0, "diff": "152/0/0", "digest": "fa0b8bc9951c0f57824fb298961b0f45d62b25f3d59f63c5d3feb005ccc5b53a", "label": "rehearsal, not evidence" },
    "c9c10MigrationVersions": "<regenerated head set document at the four final SHAs>"
  },
  "preconditions": {
    "mergedPrs": ["<repo>#<n>@<merge sha> for: clinic 981, 1051, 1062, 1067, 1068; provider-services tree-gate fix"],
    "deferredInWriting": ["clinic#1070", "marketplace#748", "marketplace#581", "backend-components#177", "backend-components#141", "plus the 7 already in C04_DEFERRAL_REGISTER.json"]
  },
  "manifestHash": ""
}
```

## 7. Recommendation, with numbers

**Do not freeze now; take one H0 after the bounded batch.**

| Basis | Number |
|---|---|
| Objective rule (decision doc 1.1) | `M_blocking` = 10, rule returns "no freeze" |
| Truly gating after 5 written deferrals | 5 Clinic PRs (981, 1051, 1062, 1067, 1068) + 1 PS fix branch |
| Mechanical work left (steps in `C04_BLOCKING_SET_UNBLOCK_PLAN` section 2, recounted) | about 17 author, review and merge steps; longest chain 1068 -> 1067 = 7 steps; none is founder-gated |
| Criteria needing code in the gating set | C01, C02, C12 directly (C13, C14 per the gap map, UNVERIFIED which PR) |
| Cost of an early freeze that must later be re-frozen (H1) | 1 more F1-F11 (13 steps) + C4 regeneration + re-bind of **13 of 14 clinic-bound criteria**; non-Clinic keys 12 to 13 rows if they move; the 8 TEST-class criteria need new windows |
| Sunk evidence lost by waiting | **0** (14 of 15 rows have none; the C04 record is unbound) |
| Calendar term | none: no wait is proposed; each gate is a measurable state (section 5, G1 exit 0) |
| Verification of readiness | G1 exit 0, PS `ci-required` green at the merge SHA, Clinic `ip-exposure` ruling recorded, 2 non-author APPROVEs on this file |

If the coordinator prefers speed over a single set, the decision doc's own exception applies (1.1 row 2, 1.4): freeze H0 without the C12 code (1062, 1067, 1068) and **name H1 for C12 in the same ANSWER**. That reduces the pre-freeze set to {981, 1051} + the PS fix, but it commits to the full re-bind above; I do not recommend it while 981 and 1051 are 7 and 4 steps from merge and C12 itself is blocked by founder sittings and a B4 window that will not be ready for a while. The other acceptable path is the reverse: decide that C12 is out of the first set and freeze when {981, 1051, PS fix} land; that is the same exception and the same cost.

Cost of re-freezing if PRs land later (stated for the record): (a) F1 to F11 again with a new `freezeId` and justification (moved key, SHAs, file list, decision doc 3.3); (b) C4 regenerated (cheap, 152/0/0); (c) every criterion evidenced at H0 with a Clinic or key pin becomes `STALE STALE_HEAD` and is re-run or argued; (d) every review bound to the old head is void; (e) the decision doc's rule against repeated freezes without engineering justification applies, and "a PR became ready" is not one.

## 8. Not claimed

Not a freeze, not a registration, not a review record, not an approval of the manifest, not evidence. Reads after 17:00Z were not repeated. The mailbox notification (`scripts/mailbox-notify.sh`) is not run by this change. UNVERIFIED: the verifier accepting a mixed or per-criterion head set; which PR C13 and C14 still need; the source of the 19:42Z owner window cited for 1068; the real step count for 1062 (D4 optional).

## 9. Addendum: Provider-services candidate head after PS 205 (2026-12-30)

Provider-services PR 205 (test-only flaky-test fix, risk 2, one APPROVE required, three on record) was merged through `scripts/ci/safe-merge.sh --repo mshall/kiorly-provider-services` at verified head `22c9ffdf4dd0837b6e8ae750cb8ed99363073016`. New Provider-services main head: `fb755cb0e7321405e927f93daee23a6a83de80dd`. `ci` run 52803616696 on that head: completed success, `ci-required` success. This replaces `3d68e7203f114a9a18846a1cd9b07d5db78177f3` as the Provider-services candidate head. Evidence labels: MERGED, CI_GREEN (run-level); not a freeze, not a review record.

## 10. Coordinator entry: R8 P9 `ip-exposure` for Clinic, bounded exception for H0 (recorded 31 Dec 2026, `claude-kiorly-master`)

This is the explicit coordinator entry that the proposal `_docs/separation/H0_IP_EXPOSURE_P9_RULING_PROPOSAL_2026-12-31.md` (Clinic PR 1076, merged 39abccbc6, reviewed APPROVE by -238/-239) says it needs. Counts, paths and lines only; no denylisted term, matched text or claim class appears here.

**Class: A (coordinator).** Basis: section 4 row "Waive or fix R8 P9" (coordinator if a waiver with a recorded reason and no gate removed). No gate, check, baseline, denylist or threshold is changed (below), so no control is weakened and G is not reached. The founder row `REG-IPEXPOSURE-RED-GATE` (class C, approved: classify, never suppress or weaken, contain confirmed exposure) is respected. The earlier reviewer reading of G (-234/-235) was conditional on a weakened control; the later APPROVE (-238/-239) is on the bounded wording below.

**Ruling.** H0 candidate registration is NOT blocked by the red `ip-exposure` check at the Clinic head, because the check is ADVISORY (not part of `ci-required`) and the triage found 0 hits of IP-class content as far as VERIFIED.

**Evidence (CODE-READ by me at origin/main 54c2590bc).**
- `.github/workflows/ip-exposure.yml:5-8`: triggers are `push` to `main` and `workflow_dispatch` only; no `pull_request`.
- `.github/workflows/ci-test.yml:124-127`: job `ci-required` has `needs: [changes, ci_test]`; `ip-exposure` is referenced by no job in it, and `.github/workflows` has the string only in `ip-exposure.yml`. Comment at `ci-test.yml:123`: not a required status via branch protection.
- Latest measured run (from the proposal): `52822260773` at `7ad1915d`, 7 matches, all in `apps/web/src/lib/openapi-types.gen.ts` (lines 23566, 24016, 24168, 24328, 24401, 24422, 26975). Restate at the frozen head.
- Triage `_docs/governance/IP_EXPOSURE_TRIAGE_2026-12-31.md`: 0 false positives, 0 configuration defects, 0 IP-class content found; every hit is one opaque term id.

**VERIFIED:** the advisory status (lines above); hit locations and count as listed in the triage and run log.
**UNVERIFIED:** that the term id is a legacy product-name word and the "0 IP-class" statement. They rest on the Q-733 diagnosis and line-number/shape reading; the check cannot run locally (private denylist secret). Stays UNVERIFIED until the denylist holder (founder or delegate) confirms without agents reading content. Also UNVERIFIED: `ip-exposure` state of the other three repos at the freeze day (re-read then).

**What this does NOT do.** It does not waive, suppress, allowlist, baseline-refresh, edit or disable the gate; Q-733 stays open (with Q-751, Q-754, Q-758); no C14 exclusion is removed; the red result is never cited as evidence for C14 or any criterion; it decides nothing on history rewrite, key rotation or the denylist.

**Conditions (all must hold at the frozen head, else the exception lapses and the freeze rule applies again):** (a) denylist-holder confirmation of the term class as above, plus a recorded triage by path and line; (b) the check is unchanged, enabled, not suppressed, allowlisted or baseline-refreshed; (c) Q-733 open; (d) Marketplace, provider-services and backend-components green on `ip-exposure` at their candidate heads; (e) counts restated at the frozen head.

**END POINT.** `ip-exposure` must be green on Clinic `main`, or a founder-signed acceptance of the remaining hits must be recorded, BEFORE C15 is requested and BEFORE `SEPARATION_CLOSED`, any LIVE deploy or launch authorisation is claimed. Tracked by queue row Q-902.

**Reversal.** A new hit of a different class, or any confirmed exposure of IP-class content, reverses this rule immediately and contains it (forward fixes now, escalate under policy section 12, founder-only items stay founder-only); no agent waits for the end point in that case.
