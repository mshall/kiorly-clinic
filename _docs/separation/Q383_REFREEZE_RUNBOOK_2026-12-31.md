# Q-383 re-freeze runbook (S0 / H0), pre-staged for 31 Dec 2026

> C4 VERIFIER NOTE (31 Dec 2026): C4 verifier of record: see manifest row 4. Mentions of kimi as the C4 verifier below describe row 4 as merged by Clinic PR 1035; Clinic PR 1105 proposes `claude-independent-reviewer` instead (proposed in PR 1105, ruling pending; no approval exists). The session ids and front-matter values quoted below are literals of the PR 1035 state and change only if the ruling lands.

Author: `claude` (docs only). Status: PRE-STAGED PROCEDURE. Nothing in this file is executed, registered or claimed. **No SHA is chosen here**: the coordinator picks `H0` and the four candidate heads at freeze time; every `<...>` below is a placeholder that only a command run at freeze time can fill. **C4 and every other criterion stay NOT MET** until `node scripts/separation/ah-c2-verify.mjs` prints MET. No evidence-register write, no manifest edit, no deploy, no TEST window, no secret.

Labels: CODE-READ (file at `origin/main` `00e499e0`, 30 Dec 2026), QUEUE (rows Q-381, Q-382, Q-383, Q-384, Q-385, Q-428 in `_docs/agent-queue/WORK_QUEUE.md`), MEASURED (read-only `gh pr view` on 30 Dec 2026, section 1), UNVERIFIED (everything else). Sources: `C4_DRYRUN_2026-12-31.md`, `AH_C2_EVIDENCE_RECONCILIATION_2026-12-30.md`, `LANDING_ORDER_2026-12-31.md`, `Q428_C4_CANDIDATE_HEAD_REGISTRATION_DESIGN_2026-12-28.md`, `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md`, mailbox `20261230T0838Z` (coordinator ruling, Q-428 section 7 option B) and `20261230T0843Z` (kimi C4 verifier session id), and the code of `scripts/separation/ah-c2-verify.mjs`, `ah-c2-registration-chain.mjs`, `ah-c2-closure-run.mjs`, `ah-c2-evidence-record.mjs`, `ah-c2-c4-independent.mjs`, `ah-c2-reviews-from-mailbox.mjs`.

## 0. Why a re-freeze, in four lines

- The registered 28 Dec `H0` is `df8ea3e5cd4f064b4cd0e0d3426b9d17f8c7b95f` (old record, section 4). Clinic `main` has moved past it by code (934 commits, 85 non-`_docs/` paths at the 30 Dec dry run), so `ah-c2-registration-chain.mjs` refuses it (`REFUSED: path(s) outside _docs/`). It cannot be the candidate with a later `T`.
- A new `H0` is needed that is an ancestor of Clinic `main` such that every later change is docs-only (the `_docs/`-only rule, R1 of Q-476).
- `candidate.repos.*.sha` are all `null` today, so every record would end `CANDIDATE_HEAD_UNSET`.
- The C4 record must be regenerated at the new heads into a NEW evidence file (section 4); the old one is untouched.

## 1. Preconditions to check first (all read-only; stop and report if any fails)

| # | Check | Command (read-only) | Expected | State on 30 Dec (MEASURED) |
|---|---|---|---|---|
| P1 | Workspace 646 merged | `gh pr view 646 --repo mshall/kiorly-workspace --json state,mergeStateStatus,headRefOid` | `MERGED` | OPEN, not draft, `CLEAN`, head `d4b9e3b0`, base `main` |
| P2 | Workspace 649 merged (after 646; retargeted to `main`) | same with `649` | `MERGED` | OPEN, DRAFT, `CLEAN`, head `a95fb503`, base still `deepseek/q370-per-service-env` |
| P3 | Workspace 650 merged (after 649; retargeted) | same with `650` | `MERGED` | OPEN, DRAFT, `UNSTABLE`, head `2f9f9d3e` (queue/landing doc cites `bf8500b5`: re-read), base `deepseek/q533-per-service-env-render` |
| P4 | Clinic 981 merged (Q-532, C2 owner map; after 649 per `LANDING_ORDER`) | `gh pr view 981 --repo mshall/kiorly-clinic --json state,mergeStateStatus,headRefOid` | `MERGED` | OPEN, DRAFT, `UNKNOWN`, head `b3d4064e`; Q-776: a merge of `origin/main` makes a new head and voids both review records |
| P5 | `ci-required` green on the exact merge head of each of P1 to P4 | `gh pr checks <n> --repo mshall/<repo>` and compare the head with `headRefOid` | success at that head | UNVERIFIED |
| P6 | Every other Clinic code PR the coordinator wants in has merged or is deferred in writing (candidates seen: Clinic 995 to 1000, non-draft code PRs) | `gh pr list --repo mshall/kiorly-clinic --state open --json number,isDraft,headRefOid,files --limit 100` | none left that would merge after `H0` and touch `scripts/`, `apps/`, `.github/`, `infra/`, `package*.json` or `apps/api/prisma/` | UNVERIFIED |
| P7 | Pre-H0 manifest edit (Q-428 design 3a) landed through a normal reviewed PR: row 4 `verifiers: [{agent: kimi, session: kimi-c4-verifier-20261230-38d8d88a7ceb}]`, `blocker: null`, final `knownGap` | `node -e "const m=require('./_docs/separation/ah-c2-manifest.json');const r=m.rows.find(x=>x.id===4);console.log(JSON.stringify([r.verifiers,r.blocker,r.knownGap]))"` on `origin/main` | verifier set, `blocker` null | NOT landed (row 4 `verifiers: []`, `blocker` still a string at the 30 Dec dry run). Any manifest change outside `candidate.repos.*.sha` and `rows[*].evidence` after `H0` makes the chain refuse |
| P8 | Docs-only freeze window: no `scripts/separation/**`, `_docs/separation/**` (except new status-A evidence files the head manifest references), `apps/api/prisma/**` or other verifier-input change merges between `H0` and `T`. This runbook, `C4_DRYRUN_2026-12-31.md` and every other `_docs/separation/` file must be final BEFORE `H0`: editing them later is refused by the chain (`R1_INPUT_PATH_CHANGED`) | `git diff --name-status <H0>..origin/main` (section 7 step R2) | empty or only `_docs/agent-mailbox/` additions and the section 5 registration files | UNVERIFIED until `H0` exists |
| P9 | `ip-exposure` green at each of the four candidate heads (R8 ruling) | `gh run list` or the repo's check on the head commit | green | UNVERIFIED (Marketplace `main` had failures on 28 Dec) |
| P10 | The two non-author reviews at the exact live heads exist for P1 to P4 | mailbox `ANSWER` files bound to the post-merge head; see `LANDING_ORDER_2026-12-31.md` rules | per landing order | kimi APPROVE at 646 `d4b9e3b0` and 649 `a95fb503` (mailbox `0843Z`); independent reviewer records per `LANDING_ORDER`; retargets create new heads and need re-binding |
| P11 | Time budget: the old record expires `2026-12-31T22:30:11Z` (section 6); the new record's 72 h window must cover steps 4 to 9 | `date -u` | enough UTC time left | UNVERIFIED |

If P1 to P4 are not all `MERGED` with green `ci-required`, do not choose `H0`. Landing order and merge owners (coordinator via `safe-merge`) are in `LANDING_ORDER_2026-12-31.md`; the author never merges.

## 2. Roles

| Role | Who | Does |
|---|---|---|
| Coordinator | `claude-coordinator` | merges P1 to P4, names `H0` and the four candidate SHAs, runs registration commit and the closure run, owns the manifest edit |
| Regenerator | `deepseek` (author of the C4 tool; evidence only, never the verifier) | step 3 below: new evidence file at `H0` |
| C4 verifier | `kimi`, session `kimi-c4-verifier-20261230-38d8d88a7ceb` (used for this one record only, never as a PR `review-session`) | step 4: independent recompute and the ANSWER bound to `H0` |
| Independent session | any non-author family (kimi, claude-independent-reviewer) | section 8: re-derives the chain and the verifier verdict |
| Founder | none for this runbook | C15 signature and F-items are not part of it |

## 3. Ordered steps (execute the minute P1 to P11 hold)

Evidence classes: `CODE-READ`, `MEASURED` (a command run, output kept), `FIXTURE_TESTED`, `MET` (only the verifier prints it). The re-freeze produces no `TEST_SNAPSHOT_VERIFIED` or `TEST_RUNTIME_VERIFIED`.

| Step | Who | Command (placeholders in `<>`) | Expected output | Evidence produced |
|---|---|---|---|---|
| F0 | coordinator | run section 1 P1 to P11 | all hold | CODE-READ checklist, stored in the coordinator's freeze ANSWER |
| F1 | coordinator | read the four heads immediately before choosing: `for r in kiorly-clinic kiorly-marketplace kiorly-provider-services kiorly-backend-components; do echo -n "$r "; gh api repos/mshall/$r/commits/main --jq .sha; done` | four 40-hex SHAs | CODE-READ, at UTC `<time>` |
| F2 | coordinator | name `H0` = the Clinic `origin/main` SHA at F1 (a docs-only ancestor candidate for everything that follows; the coordinator announces it by mailbox ANSWER so nobody pushes code after it), and announce the other three SHAs as `PS`, `BC`, `MP` | one mailbox ANSWER with `H0`, `MP`, `PS`, `BC`, UTC time | CODE-READ; no manifest write yet |
| F3 | deepseek | fetch the three C4 inputs read-only at the frozen refs into a scratch dir: schema `gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-provider-services/contents/apps/api/prisma/schema.prisma?ref=<PS>"`, owners `.../kiorly-backend-components/contents/src/model-databases.json?ref=<BC>`, claim table `.../kiorly-clinic/contents/_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md?ref=<H0>`; then `shasum -a 256` each | three files; sha256 recorded (the 28 Dec pins were `9941ec24...` schema, `5679e34e...` owners, `8504b459...` claim table; they may legitimately differ now, so record what you measure) | MEASURED input digests |
| F4 | deepseek | `node scripts/separation/ah-c2-c4-independent.mjs --schema <scratch>/schema.prisma --owners <scratch>/model-databases.json --claimed <scratch>/claim.md --claimed-count 152 --names --json <scratch>/c4.json` | rc 0; `schemaModels`, `owned`, `nonOwned 152`, `unmapped 0`, `diff common/recomputedOnly/claimedOnly 152/0/0`, `names.unmapped []`, `criterion4: AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD`. Any other number: STOP, report the diff, do not register | MEASURED, LOCAL |
| F5 | deepseek | write a NEW file `_docs/separation/evidence/c4-non-owned-accounted-<suffix>.json` (suffix new, never `20261228`; draft in section 4) in a worktree; then `node scripts/separation/ah-c2-evidence-record.mjs check <that file>` (expect exit 0; if candidate SHAs are still `null` at this time `check` accepts the shaSet, it only compares when a candidate is registered) and `... register <that file>` WITHOUT `--write` | `check` exit 0; `register` prints a dry run with the sha256 line, `dry run (no --write): manifest not modified` | MEASURED, FIXTURE_TESTED tool; nothing registered |
| F6 | kimi | independent recompute of F4 from the same three frozen inputs by an own method, then a mailbox `ANSWER` file with front matter `type: ANSWER`, `criterion: 4`, `review-repo: clinic`, `review-session: kimi-c4-verifier-20261230-38d8d88a7ceb`, `review-head: <H0>` (and `bound-head: <H0>`), `review-verdict: APPROVE` or `CHANGES_REQUESTED`, `review-reviewer: kimi`; pushed to `origin/main` (mailbox additions are allowed after `H0`) | file appears in `ah-c2-reviews-from-mailbox.mjs` output with `source origin/main` | CODE-READ review record bound to `H0` |
| F7 | coordinator | ONE registration commit whose parent chain keeps `H0` an ancestor, changing only: the four `candidate.repos.<repo>.sha` = `<H0>`, `<MP>`, `<PS>`, `<BC>`; `rows[id=4].evidence` replaced by `[ <newRef> ]` (the new file only, status `A`; the old ref is dropped from the array so `STALE_HEAD` does not fire; the old file stays byte-identical on disk); plus the new evidence file itself. Nothing else (Q-428 design 3b). The ref line is `{ "file": "evidence/c4-non-owned-accounted-<suffix>.json", "sha256": "<from F5 dry run>" }` in the existing shape of row 4 `evidence` | `git diff --name-status <H0>..HEAD` shows only the manifest (`M`) and the new evidence file (`A`) and mailbox `A` files | CODE-READ; this is the only write to the manifest and it is the coordinator's |
| F8 | coordinator or any session | `T` = Clinic `origin/main` SHA after F7. `node scripts/separation/ah-c2-registration-chain.mjs --repo-dir <clinic checkout> --h0 <H0> --head <T> > <scratch>/chain.json; echo rc=$?; node scripts/separation/ah-c2-registration-chain.mjs --verify <scratch>/chain.json` | rc 0 on both; chain `ancestor: true`, all changed paths under `_docs/`, `skeletonSha256.h0 == skeletonSha256.head` | MEASURED, FIXTURE_TESTED tool |
| F9 | coordinator | write `<scratch>/heads.json` = `{"clinic":"<T>","marketplace":"<MP>","provider-services":"<PS>","backend-components":"<BC>"}`; then `node scripts/separation/ah-c2-reviews-from-mailbox.mjs --ref <T> --source origin/main > <scratch>/reviews.json` | `reviews.json` with the F6 record (and any others), `source` `origin/main` | MEASURED |
| F10 | coordinator | `node scripts/separation/ah-c2-closure-run.mjs --repo-dir <clinic checkout> --h0 <H0> --ref <T> --source origin/main --reviews <scratch>/reviews.json --heads <scratch>/heads.json --now <UTC now>` | `valid: true`, prints `h0`, `ref`, `originMainSha`, `reviewsSha256`, `headsSha256`, `now`; rc 0 | MEASURED, R1 closure-run record |
| F11 | coordinator | `node scripts/separation/ah-c2-verify.mjs --reviews <scratch>/reviews.json --remote-heads <scratch>/heads.json --registration-chain <scratch>/chain.json --now <same UTC now>` | C04 line printed as is. MET only if the verifier says `MET`; the other 14 criteria stay `NOT_RUN` or their own state (`VERDICT: NO_GO`, rc 1, is expected with metOf14 below 14) | MET is the verifier output only; a reviewer or this file never claims it |
| F12 | coordinator | post the freeze result as a mailbox ANSWER (`H0`, `T`, four SHAs, the F8, F10, F11 outputs, the new evidence file sha256, expiry of the record) and `scripts/mailbox-notify.sh <file>`; update Q-383 and the criteria ledger only with those outputs | one ANSWER file | CODE-READ pointer to the MEASURED outputs |

Remote heads in F9/F11: for the three non-Clinic repos the registered SHA and the live head must be strictly equal at F11, so F1 to F11 must not straddle a merge in marketplace, provider-services or backend-components. Clinic alone may move, and only by docs-only descendants (the chain). If a non-Clinic head moves: redo from F1 (new SHAs), reuse F4 only if the three input digests are byte-identical, and say so.

## 4. Draft of the new C4 record (placeholders ONLY for values that do not exist yet)

Same shape as `evidence/c4-non-owned-accounted-20261228.json` (CODE-READ). Fields not listed are not allowed (`ah-c2-evidence-record.mjs` refuses unknown keys). Numbers in `measured` stay as the threshold requires (0, 0, 149, 3, 152); if the real run differs, do not edit them: report the difference.

```json
{
  "criterion": 4,
  "kind": "MEASURED",
  "environment": "LOCAL",
  "mockOnly": false,
  "skipped": 0,
  "command": "node scripts/separation/ah-c2-c4-independent.mjs --schema <provider-services apps/api/prisma/schema.prisma @<PS> sha256 <SCHEMA_SHA256>> --owners <backend-components src/model-databases.json @<BC> sha256 <OWNERS_SHA256>> --claimed <clinic _docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md @<H0> sha256 <CLAIM_SHA256>> --names",
  "expected": "<copy of actual after the real run, character for character>",
  "actual": "<the real run summary line from F4, nothing invented>",
  "measured": { "unowned_models": 0, "transitional_without_expiry": 0, "transitional_count": 149, "contract_count": 3, "non_owned_total": 152, "schema_models": "<from run>", "owned_models": "<from run>" },
  "shaSet": { "clinic": "<H0>" },
  "executedAtUtc": "<UTC of F4, ends in Z>",
  "validUntilUtc": "<executedAtUtc + 72 h at most, ends in Z>",
  "notes": "<what was measured, input pins, label MEASURED, no MET claim; author deepseek supplies evidence only, kimi is the verifier>"
}
```

- `shaSet` needs only `clinic` for C4 (`applicableRepos: ["clinic"]`); the other three SHAs still must be registered as candidates (F7).
- `expected` must equal `actual` or `check` refuses ("actual differs from expected").
- The file must not contain a credential-looking value (the tool refuses it).
- Never overwrite `evidence/c4-non-owned-accounted-20261228.json`: it is referenced by the manifest at the old state and its sha256 is pinned.

## 5. What step F7 may and may not touch (docs-only-ancestor rule, CODE-READ)

Allowed between `H0` and `T`: new `_docs/agent-mailbox/` files; `_docs/separation/ah-c2-manifest.json` ONLY in `candidate.repos.*.sha` and `rows[*].evidence`; one NEW status-`A` file under `_docs/separation/evidence/` that the head manifest references. Refused (chain reason `R1_INPUT_PATH_CHANGED`, `R1_MAILBOX_RECORD_MUTATED` or skeleton mismatch, verifier state `STALE MOVED_REMOTE`): any path outside `_docs/`; any edit to an existing file under `_docs/separation/`; a change to `thresholds`, `verifiers`, `blocker`, `knownGap` or other manifest fields; a modified or deleted mailbox file. A refusal means restart from a new `H0`; do not loosen anything.

## 6. Expiry handling

- Old record `evidence/c4-non-owned-accounted-20261228.json`: `executedAtUtc 2026-12-28T22:30:11Z`, `validUntilUtc 2026-12-31T22:30:11Z`, `shaSet.clinic df8ea3e5...`. The verifier marks evidence `STALE EXPIRED` when `validUntilUtc <= now` or `now - executedAtUtc > 72 h` (`maxEvidenceAgeHours` 72), whichever is earlier.
- Today it counts for nothing: candidates are `null` (`CANDIDATE_HEAD_UNSET`), no verifier is bound, and `H0` `df8ea3e5` is no docs-only ancestor. So letting it expire loses nothing; it must not be "refreshed" by editing it.
- Plan: finish F1 to F11 well before `2026-12-31T22:30Z` so the new record (own 72 h window from its own `executedAtUtc`) replaces the old ref in `rows[4].evidence`. If the freeze slips past that time, the old record is `STALE EXPIRED`, which is harmless; continue with the new record. The decisive clock is the new record: all of F5 to F11 must happen inside its 72 h, and the verifier run `--now` must be inside it too.
- Any other registered evidence (C13 `c13.json` etc.) has its own 72 h window; do not assume one record covers another.
- A record that ages out after registration needs a new evidence file and a new registration commit at the same `H0` (additive `A` file plus `rows[*].evidence` change are excluded from the skeleton), no new `H0`, as long as no verifier input changed.

## 7. Independent C4 verifier session: what it needs

The foreign-family verifier (kimi, session `kimi-c4-verifier-20261230-38d8d88a7ceb`) must not be an author of the C4 tool, of the claim table or of the manifest row (row author `claude-w644`, evidence author `deepseek`), and the session id must not have been a `review-session` anywhere else.

Inputs it needs from the coordinator's F2 ANSWER: `H0`, `MP`, `PS`, `BC`, the new evidence file path and sha256, `T` once F7 landed.

| Step | Command (read-only; scratch directory only) | Expected |
|---|---|---|
| R1 | `git fetch origin && git merge-base --is-ancestor <H0> origin/main; echo $?` | `0` |
| R2 | `git diff --name-status <H0> origin/main` | only `_docs/agent-mailbox/` `A`, the manifest `M`, the new evidence `A` |
| R3 | `node scripts/separation/ah-c2-registration-chain.mjs --repo-dir . --h0 <H0> --head <T>` and `--verify` on the output | rc 0 |
| R4 | re-fetch the three inputs at `<PS>`, `<BC>`, `<H0>` with `gh api ... ?ref=` and `shasum -a 256`; compare with the evidence `command` pins | equal |
| R5 | `node scripts/separation/ah-c2-c4-independent.mjs ... --names --json <scratch>/mine.json` | same counts and digest as the evidence record (`nonOwned 152`, `unmapped 0`, diff `152/0/0`) |
| R6 | `node scripts/separation/ah-c2-evidence-record.mjs check <new evidence file>` | rc 0 |
| R7 | own mailbox ANSWER with the five front-matter fields (`criterion: 4`, `review-repo: clinic`, `review-session`, `review-head: <H0>`, `review-verdict`) pushed to `origin/main` | appears in `ah-c2-reviews-from-mailbox.mjs --ref <T> --source origin/main` output |
| R8 | `node scripts/separation/ah-c2-verify.mjs --reviews <reviews.json> --remote-heads <heads.json> --registration-chain <chain.json> --now <UTC>` and `--self-test` | C04 line and rc printed as is; self-test green (1 positive, 8 negative, 11 extra at the 30 Dec run) |

Never: write the evidence register, the manifest or a candidate SHA; use `--write`; claim MET.

## 8. Read-only dry-run command list (safe before `H0`; nothing is written outside a scratch directory)

Use the session scratch directory for `<scratch>`. These do not touch the register, the manifest or any repo.

```
# preconditions
gh pr view 646 --repo mshall/kiorly-workspace --json state,isDraft,mergeStateStatus,headRefOid,baseRefName
gh pr view 649 --repo mshall/kiorly-workspace --json state,isDraft,mergeStateStatus,headRefOid,baseRefName
gh pr view 650 --repo mshall/kiorly-workspace --json state,isDraft,mergeStateStatus,headRefOid,baseRefName
gh pr view 981 --repo mshall/kiorly-clinic    --json state,isDraft,mergeStateStatus,headRefOid,baseRefName
gh pr list --repo mshall/kiorly-clinic --state open --json number,isDraft,headRefOid --limit 100
# heads (candidates for a rehearsal only; they move with every merge)
for r in kiorly-clinic kiorly-marketplace kiorly-provider-services kiorly-backend-components; do echo -n "$r "; gh api repos/mshall/$r/commits/main --jq .sha; done
# would the docs-only rule hold for a rehearsal H0 (use the current Clinic main as <H0rehearsal>; fails today for df8ea3e5)
node scripts/separation/ah-c2-registration-chain.mjs --repo-dir <clinic worktree> --h0 df8ea3e5cd4f064b4cd0e0d3426b9d17f8c7b95f --head <origin/main sha>
git diff --name-status <H0rehearsal>..origin/main -- . ':!_docs/agent-mailbox'
# C4 script on current inputs, to a scratch file (rehearsal of F3/F4)
node scripts/separation/ah-c2-c4-independent.mjs --schema <scratch>/schema.prisma --owners <scratch>/model-databases.json --claimed <scratch>/claim.md --claimed-count 152 --names --json <scratch>/c4-rehearsal.json
# verifier as it stands (real manifest, simulated remote heads file in scratch)
node scripts/separation/ah-c2-verify.mjs --remote-heads <scratch>/remote-heads.json --now <UTC>
node scripts/separation/ah-c2-verify.mjs --self-test
# tool tests
node --test scripts/separation/ah-c2-registration-chain.test.mjs scripts/separation/ah-c2-closure-run.test.mjs scripts/separation/ah-c2-c4-r1-sweep.test.mjs
# check a DRAFT record shape without registering (scratch copy only)
node scripts/separation/ah-c2-evidence-record.mjs check <scratch>/draft-record.json
```

Rehearsal outputs are `MEASURED` for the rehearsal only; they bind no head and register nothing.

## 9. Stop conditions

STOP and report (do not improvise) when: a precondition fails; F4 differs from 152/0/0 or `unmapped` is not 0; the chain refuses; a non-Clinic head moved during F1 to F11; `check` fails; the verifier prints anything but a plain C04 state. Never weaken a threshold, add a gate exception, edit an existing evidence file, use `--theirs`/`--ours`, or force-push. C9 and C10: a candidate change that matches the invalidation rule in `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md` section 6 invalidates the Q-384/Q-385/Q-388 BEFORE/AFTER evidence taken against the old set; the new set needs its own equivalence argument or a rerun (Q-388 says so), and this runbook claims nothing about C9 or C10.

## 10. Non-claims

No SHA was chosen or recorded; the four heads, `H0` and `T` do not exist yet. No candidate field, manifest row or evidence register entry was written. The state table in section 1 is a point-in-time read (30 Dec 2026) and moves. C4, C9, C10 and C2 stay NOT MET. Commands in sections 3, 7 and 8 were read from the code, not all executed for this file; the 30 Dec dry run (`C4_DRYRUN_2026-12-31.md`) is the executed evidence for the verifier and script behaviour.
