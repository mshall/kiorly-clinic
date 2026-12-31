# Q-383 H0 re-freeze: ops-ready command sheet and current-head rehearsal (deepseek, 30 Dec 2026)

> C4 VERIFIER NOTE (31 Dec 2026): C4 verifier of record: see manifest row 4. Mentions of kimi as the C4 verifier below describe row 4 as merged by Clinic PR 1035; Clinic PR 1105 proposes `claude-independent-reviewer` instead (proposed in PR 1105, ruling pending; no approval exists). The session ids and front-matter values quoted below are literals of the PR 1035 state and change only if the ruling lands.

Author: `deepseek` (docs only; non-author of `C4_PRE_H0_MANIFEST_AND_REGENERATE_PREP_2026-12-31.md`, `C4_DRYRUN_2026-12-31.md`, `Q383_H0_REFREEZE_RUNBOOK_2026-12-31.md` and `Q383_REFREEZE_RUNBOOK_2026-12-31.md`, which stay the rule sources). Status: **PREPARATION; nothing frozen or registered.** No candidate SHA is chosen, no manifest field is set, no evidence file is written, no freeze is executed, no C4 MET claim is made. MET is only ever the output of `node scripts/separation/ah-c2-verify.mjs` after `H0`.

This sheet does not restate the rules. It gives the exact command set to run once the coordinator names `H0`, the current manifest state, the measured rehearsal at current heads (expected **`nonOwned 152, unmapped 0, diff 152/0/0`**) and the blockers still open. Sources: `C4_PRE_H0_MANIFEST_AND_REGENERATE_PREP_2026-12-31.md` (R0 to R16), `C4_DRYRUN_2026-12-31.md` (blockers B1 to B7), `H0_MERGE_OR_DEFER_LIST_2026-12-31.md`, `Q383_H0_REFREEZE_RUNBOOK_2026-12-31.md`, `AH_C2_NEXT_ACTION_MAP_2026-12-31.md` (C04).

## 1. Read-only rehearsal at current heads (MEASURED 2026-12-30T10:58Z; no manifest or evidence write)

Heads read with `gh api repos/mshall/<repo>/commits/main --jq .sha` (they move every few minutes; **these are readings, not a freeze**):

| Manifest key | Repo | Read at 10:58Z | Input used by C4 |
|---|---|---|---|
| `clinic` | `mshall/kiorly-clinic` | `e2797fa850917db65cf041aad417b7ec3a37006d` | `_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md` |
| `marketplace` | `mshall/kiorly-marketplace` | `8d9debcecf658800532679e2c144e8432b404a7c` | not read by C4 |
| `provider-services` | `mshall/kiorly-provider-services` | `d236340ccf88ecca2a50195aafc5b9cd0fadc1fa` | `apps/api/prisma/schema.prisma` |
| `backend-components` | `mshall/kiorly-backend-components` | `8528674573c3e2d3fb0d18f622eee20c65080713` | `src/model-databases.json` |

Inputs fetched read-only with `gh api -H "Accept: application/vnd.github.raw" ".../contents/<path>?ref=<read SHA>"` into a scratch directory. Their sha256 values equal the pinned inputs of the 28 Dec record (`schema.prisma` `9941ec246d403141…`, `model-databases.json` `5679e34ef90f79cd…`, claim table `8504b4590ab6d230…`).

**C4 independent script (MEASURED, exit 0):**

```
node scripts/separation/ah-c2-c4-independent.mjs --schema <scratch>/schema.prisma --owners <scratch>/model-databases.json \
  --claimed <scratch>/claim.md --claimed-count 152 --names
```

Observed: `schemaModels 282, owned 130, recomputed nonOwned 152, unmapped 0`, digest `fa0b8bc9951c0f57824fb298961b0f45d62b25f3d59f63c5d3feb005ccc5b53a` (recomputed and claimed equal), `claimed rows 152, claimedCount 152, rowsWithoutExpiry 0`, `diff common/recomputedOnly/claimedOnly 152/0/0`, `names.unmapped []`, `record: no record`, `criterion4: AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD`. **Expected result at H0 is the same `152/0/0`; anything else is STOP, do not register.**

**Verifier / self-test (MEASURED on the current manifest):**

```
node scripts/separation/ah-c2-verify.mjs --remote-heads <scratch>/heads.json --now <UTC now>
node scripts/separation/ah-c2-verify.mjs --self-test
```

Observed: `C04 BLOCKED BLOCKER_RECORDED` (candidate SHAs still `null`, old record only), `metOf14 0`, `VERDICT: NO_GO`; self-test `1 of 1 positive green, 8 of 8 negative red, 11 extra`. Nothing was written to the manifest or evidence.

## 2. Current pre-H0 manifest state (after PR 1035 merged)

`_docs/separation/ah-c2-manifest.json` at the rehearsal read: sha256 `27bc94989a2cf1a778353a8f0cfc74afde4751bd42d95d47552fdeefe25655ee`.

| Field | Now | Meaning |
|---|---|---|
| `candidate.repos.*.sha` | all `null` | set only by the **registration commit** at F7 |
| `rows[id=4].verifiers` | `[{agent: kimi, session: kimi-c4-verifier-20261230-38d8d88a7ceb}]` | pre-H0 edit landed (Clinic PR 1035 merged at `4aa773cf`) |
| `rows[id=4].blocker` | `null` | pre-H0 edit landed |
| `rows[id=4].knownGap` | final text ending `heads frozen at H0; kimi is the C4 verifier of record` | pre-H0 edit landed |
| `rows[id=4].evidence` | old `evidence/c4-non-owned-accounted-20261228.json` only | replaced by the new record in the registration commit |
| `rows[id=4].threshold` | threshold object unchanged: its check carries `152` (`149` transitional + `3` contract), digest `fa0b8bc9…b5b` | fixed; not edited by the registration commit — never replace the object with scalar `152` (that would change `manifestSkeleton` and break the chain) |

**No second pre-H0 manifest PR is needed.** The pre-H0 edit exists and is merged; the only manifest change still to come is the **registration commit** at `H0` (excluded fields only), whose exact text/template is in section 4. If the coordinator decides to change any other non-excluded manifest field before `H0`, that must be its own reviewed PR **before** `F2`; after `H0` it is refused.

## 3. Exact command set at H0 (run only after the coordinator announces H0; nothing here is a freeze)

Basis: `C4_PRE_H0_MANIFEST_AND_REGENERATE_PREP_2026-12-31.md` R0 to R16 and `Q383_REFREEZE_RUNBOOK_2026-12-31.md` F0 to F12. `<scratch>` is a temporary directory; `<repo>` is a Clinic checkout at `origin/main`. Never use `--write` in F3 to F5. STOP on any unexpected result.

| Step | Owner | Command (text, not executed) | Expected |
|---|---|---|---|
| R0 | coordinator | `for r in kiorly-clinic kiorly-marketplace kiorly-provider-services kiorly-backend-components; do echo -n "$r "; gh api repos/mshall/$r/commits/main --jq .sha; done` | four 40-hex SHAs; `H0` = clinic, `MP` = marketplace, `PS` = provider-services, `BC` = backend-components |
| R1 | deepseek | `gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-provider-services/contents/apps/api/prisma/schema.prisma?ref=<PS>" > <scratch>/schema.prisma` | rc 0, non-empty |
| R2 | deepseek | `gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-backend-components/contents/src/model-databases.json?ref=<BC>" > <scratch>/model-databases.json` | rc 0, valid JSON |
| R3 | deepseek | `gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-clinic/contents/_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md?ref=<H0>" > <scratch>/claim.md` | rc 0, non-empty |
| R4 | deepseek | `shasum -a 256 <scratch>/schema.prisma <scratch>/model-databases.json <scratch>/claim.md` | three digests; record them; compare with the rehearsal pins |
| R5 | deepseek | `node scripts/separation/ah-c2-c4-independent.mjs --schema <scratch>/schema.prisma --owners <scratch>/model-databases.json --claimed <scratch>/claim.md --claimed-count 152 --names --json <scratch>/c4.json` | rc 0; `nonOwned 152`, `unmapped 0`, diff `152/0/0`, `names.unmapped []`, `criterion4: AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD`; **anything else: STOP** |
| R6 | deepseek | write the NEW `_docs/separation/evidence/c4-non-owned-accounted-<NEW_SUFFIX>.json` (never suffix `20261228`; `shaSet.clinic = <H0>`; `executedAtUtc` = R5 time; `validUntilUtc` at most `+72h`) in a worktree | file exists; old `20261228` file untouched |
| R7 | deepseek | `node scripts/separation/ah-c2-evidence-record.mjs check _docs/separation/evidence/c4-non-owned-accounted-<NEW_SUFFIX>.json` | rc 0, `… OK <file> sha256=<hex>`; rc 2 on any refusal |
| R8 | deepseek | `node scripts/separation/ah-c2-evidence-record.mjs register _docs/separation/evidence/c4-non-owned-accounted-<NEW_SUFFIX>.json` (no `--write`) | rc 0, sha256 line + `dry run (no --write): manifest not modified` |
| R9 | kimi | independent recompute (runbook section 7), then mailbox `ANSWER` with `type: ANSWER`, `criterion: 4`, `review-repo: clinic`, `review-session: kimi-c4-verifier-20261230-38d8d88a7ceb`, `bound-head: <H0>`, `review-reviewer: kimi`, `review-verdict` | file on `origin/main` readable by the producer |
| R10 | coordinator | ONE registration commit (section 4) | structural check on `git diff --name-status <H0>..HEAD`: no path outside `_docs/`; the only `M` is `_docs/separation/ah-c2-manifest.json`; every `A` is a `_docs/agent-mailbox/*.md` file or the single new evidence file (the R9 ANSWER is among them); `rows[id=4].evidence` length 1 (other agents add mailbox files continuously, so a literal "mailbox A only" listing would false-STOP; see `Q383_C04_FREEZE_DECISION_AND_CANDIDATE_MANIFEST_2026-12-30.md` section 6 F7) |
| R11 | coordinator | `T` = Clinic `origin/main` after R10. First: `node scripts/separation/ah-c2-registration-chain.mjs --repo-dir <repo> --h0 <H0> --head <T> > <scratch>/chain.json; echo rc=$?`. Then: `node scripts/separation/ah-c2-registration-chain.mjs --repo-dir <repo> --verify <scratch>/chain.json; echo rc=$?` | rc 0 and rc 0 (`OK: …`); rc 1 = REFUSED (restart at a new H0) |
| R12 | coordinator | write `<scratch>/heads.json` = `{"clinic":"<T>","marketplace":"<MP>","provider-services":"<PS>","backend-components":"<BC>"}`; `node scripts/separation/ah-c2-reviews-from-mailbox.mjs --ref <T> --source origin/main > <scratch>/reviews.json; echo rc=$?` | rc 0; includes the R9 record |
| R13 | coordinator | `node scripts/separation/ah-c2-closure-run.mjs --repo-dir <repo> --h0 <H0> --ref <T> --source origin/main --reviews <scratch>/reviews.json --heads <scratch>/heads.json --now <UTC now>` | rc 0 `"valid": true`; rc 1 `INVALID: <reason>` |
| R14 | coordinator | `node scripts/separation/ah-c2-verify.mjs --reviews <scratch>/reviews.json --remote-heads <scratch>/heads.json --registration-chain <scratch>/chain.json --now <same UTC now>` | C04 line printed as is; `NO_GO` rc 1 is expected while `metOf14 < 14`; rc 2 = INVALID_MANIFEST; **MET only if the verifier prints it** |
| R15 | coordinator | `node scripts/separation/ah-c2-verify.mjs --self-test` | rc 0; `1 of 1 positive green, 8 of 8 negative red, 11 extra` (re-read; 30 Dec figures) |
| R16 | coordinator | freeze `ANSWER` (`H0`, `T`, four SHAs, R11/R13/R14 outputs, new evidence sha256, expiry) then `scripts/mailbox-notify.sh <file>` | one ANSWER file on main |

Constraints: the three non-Clinic SHAs must equal live heads at R14 (no merge in marketplace, provider-services or backend-components between R0 and R14; otherwise redo from R0 and reuse R5 only if the three input digests are byte-identical). Evidence must be fresh at R14 (within 72 h of R5's `executedAtUtc`). Old record `20261228` expires `2026-12-31T22:30:11Z`; it is never edited or refreshed; the new record has its own 72 h window.

## 4. Registration commit text/template (coordinator only; excluded fields only; NO SHA is filled here)

```
chore(separation): Q-383 C4 registration at H0

candidate.repos.clinic.sha            = <H0>
candidate.repos.marketplace.sha       = <MP>
candidate.repos.provider-services.sha = <PS>
candidate.repos.backend-components.sha= <BC>
rows[id=4].evidence                   = [{ file: "evidence/c4-non-owned-accounted-<NEW_SUFFIX>.json",
                                           sha256: "<from R7>" }]
+ new evidence file evidence/c4-non-owned-accounted-<NEW_SUFFIX>.json
  (shaSet.clinic = <H0>; executedAtUtc = R5 time; validUntilUtc <= executedAtUtc + 72h)

Nothing else. git diff --name-status <H0>..<T> shows: manifest M, new evidence A, R9 mailbox A.
```

No pre-H0 manifest PR text remains to be written: PR 1035 landed the only pre-H0 edit (`verifiers`, `blocker`, `knownGap`). The commit above is the **only** manifest change at H0.

## 5. Open blockers/readiness at 11:10Z (MEASURED; move with every merge/review — re-read at F0)

| # | Item | State at read | Needed before H0 |
|---|---|---|---|
| 1 | workspace 650 (Q-524) | OPEN, CLEAN, head `33761268`; kimi APPROVE at that head; IR re-review requested (`c36f7a415`); not merged | IR second non-author APPROVE at the exact head, then coordinator safe-merge |
| 2 | Clinic 981 (Q-532) | DRAFT, `b3d4064e`, CLEAN, far behind main | after 650: kimi merges main, pushes once, fresh deepseek + IR reviews at the new head, undraft, `ci-required`, safe-merge (I am on standby to review) |
| 3 | BC 273 (Q-794 slice 1) | OPEN, DRAFT, `3f304f93` (origin/main merged; diff vs main still 6 files; hosted CI 11/11); deepseek APPROVE at `3f304f93`; IR record at this merge head + PR ready still needed | conditional for C12; if kept before H0: IR delta at `3f304f93`, undraft, safe-merge |
| 4 | BC 272 (Q-807) | OPEN, CLEAN, `cb9f658e`; delta reviews pending | DEFER-AFTER-CLOSURE (blocks activation, not merge); only pre-H0 if the serve flag is turned on (not) |
| 5 | Clinic 1035 (manifest pre-H0 edit) | **MERGED** (`4aa773cf`) | none; section 2 reflects it |
| 6 | Clinic 1045 (`fixture.kx-s04-applicant`) | OPEN, `0c9205c0`; IR APPROVE (`582a1d8b1`) + kimi APPROVE at this head; hosted CI 13/13 | MERGE-BEFORE-H0; merge-ready on reviews — coordinator safe-merge |
| 7 | Clinic 1047 (G5 allow-list; clean replacement for closed 1046) | OPEN, non-draft, `ed3c05a2`; kimi + IR APPROVE at this head; hosted CI 12/12 | MERGE-BEFORE-H0; merge-ready on reviews. **Conflicts with 1045 on the shared CDK `SEED_ALLOWED_OPERATIONS` line and `run.test.mjs`**: whichever lands second must merge main and union `fixture.kx-s04-applicant` + `fixture.direct-site-synth` and update all expected lists (pilot/LIVE and tofu stay unchanged). kimi suggests naming 1047 first |
| 8 | Clinic 1037/1039/1040/1044 | 1037 + 1039 **MERGED** 11:07Z / 11:08Z; 1040 DRAFT `c877cc8d` with kimi + IR APPROVE (needs undraft); 1044 DRAFT `9f24dc85` with second IR review CHANGES_REQUESTED (needs fix + re-review) | 1040 undraft/merge; 1044 fix/re-review; both MERGE-BEFORE-H0 per merge-or-defer |
| 9 | Clinic 1041 (CP-23 sitting prep doc) | OPEN, `80c115ee`; kimi APPROVE; second non-author read pending | MERGE-BEFORE-H0 (docs under `_docs/separation/`); one more non-author read |
| 10 | Clinic 995-998 (Q-431) | OPEN; held for H0/R10 by their own text | DEFER-AFTER-CLOSURE; no merge before H0 |
| 11 | Marketplace 726, 747; BC 273/272; Clinic 1045/1047 | open | coordinator merge-or-defer decisions per `H0_MERGE_OR_DEFER_LIST_2026-12-31.md`; every Clinic code PR not merged before H0 is deferred in writing |
| 12 | old C4 record `20261228` | `executedAtUtc 2026-12-28T22:30:11Z`, expires `2026-12-31T22:30:11Z`; not an ancestor of current main | never edit/refresh; new record replaces the ref at H0 |

**Earliest realistic H0: not yet at 11:10Z** — it needs 650 merged, then 981 updated and merged, plus the merge-before-H0 Clinic PRs (and a quiet Marketplace/provider-services/backend-components window during F1 to F11). The coordinator names `H0`; no agent freezes.

## 6. Non-claims

No SHA chosen or frozen; no manifest entry written; no evidence file written; no freeze, deploy, TEST window, AWS call or credential; no C4/C9/C10 or any criterion marked MET. This file is itself under `_docs/separation/`, so it must be merged (with kimi's review) **before** H0. Everything in sections 3-4 is text to run at H0; the current-head rehearsal is a reading only and is not evidence for the registered record.
