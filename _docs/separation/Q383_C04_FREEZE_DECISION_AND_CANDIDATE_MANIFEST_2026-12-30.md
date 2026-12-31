# Q-383 / C04: freeze decision (H0 vs H1), candidate manifest, change control, executor commands (30 Dec 2026, 13:05Z read)

> C4 VERIFIER NOTE (31 Dec 2026): C4 verifier of record: see manifest row 4. Mentions of kimi as the C4 verifier below describe row 4 as merged by Clinic PR 1035; Clinic PR 1105 proposes `claude-independent-reviewer` instead (proposed in PR 1105, ruling pending; no approval exists). The session ids and front-matter values quoted below are literals of the PR 1035 state and change only if the ruling lands.

Author: `claude` (docs only). **No freeze executed, no SHA registered, no manifest or evidence write, no review record, no merge, no deploy, no AWS call, no secret.** C04 stays `BLOCKED CANDIDATE_HEAD_UNSET`; no criterion is MET (MET is only the output of `node scripts/separation/ah-c2-verify.mjs`). Freezing is the coordinator's act (F2/F7 of `Q383_REFREEZE_RUNBOOK_2026-12-31.md`) and only after the independent review of this file.

Labels: LIVE-READ = `gh api` / `gh pr list` at 2026-12-30T13:04Z for sections 2 to 4 and at 15:30Z for 1.3, 2.2 and 5 (moves with every merge; re-read at F0/F1); CODE-READ = file at Clinic `origin/main` `7a476e505`; ANALYSIS = reasoning; UNVERIFIED = not checked. Builds on `Q383_C04_CANDIDATE_HEAD_TABLE_AND_FREEZE_RECOMMENDATION_2026-12-30.md` (table of heads), `Q383_REFREEZE_RUNBOOK_2026-12-31.md` (F0 to F12), `Q383_H0_REFREEZE_RUNBOOK_2026-12-31.md`, `H0_MERGE_OR_DEFER_LIST_2026-12-31.md`, `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md` section 6. It does not repeat them.

**Revision 2 (30 Dec 2026, 15:30Z read, author `claude`; supersedes the text reviewed at `1ba4e6d7`).** Closes the CHANGES_REQUESTED findings of deepseek (`20261230T1309Z`, B1) and kimi (`20261230T1324Z`, B1 to B5) and refreshes the live reads for the merges since 13:04Z (Marketplace 749/750/752, provider-services 204, backend-components 277/279/280, Clinic 1063). Section 8 maps every finding to its fix. A new review of this revision is required; the old verdicts bind `1ba4e6d7` only and are not carried over.

Terms: `H0` = the Clinic `main` SHA named at F2 (the single candidate freeze). `H1` = a second freeze after an `H0` that moved a candidate repo, with all four SHAs re-read. `T` = Clinic `main` after the registration commit (docs-only descendant of `H0`).

## 1. Decision

**Decision: H0, one freeze, taken as a delayed single freeze. Do not freeze today. `H1` is named only under the exception in 1.4.** (ANALYSIS, coordinator ratifies; no founder ask: class A/B/C routine engineering.)

### 1.1 Objective criterion (decides H0 vs H1; no calendar term)

Let `K` = the four manifest keys `clinic`, `marketplace`, `provider-services`, `backend-components`. Let `M` = the set of open PRs whose merge would change `main` of a key in a way the chain, the verifier or evidence binding refuses after `H0`:

- any PR to a non-Clinic key (strict equality at F11, `ah-c2-verify.mjs` line "The three other repos and STALE_HEAD stay strict equality");
- any Clinic PR touching a path outside `_docs/` (chain rule, `R1_INPUT_PATH_CHANGED`);
- any Clinic PR touching any path under `_docs/separation/` (added, modified, renamed or deleted), or one of the exact pinned inputs (`ah-c2-registration-chain.mjs` `INPUT_EXACT`, including the C4 claim file under `_docs/architecture-hardening/`): the chain exempts only a NEW evidence file that the head manifest references from `rows[*].evidence`, nothing else (kimi B3, MEASURED against `inputPathHits`);
- any Clinic PR touching `_docs/separation/ah-c2-manifest.json` (added, modified, removed or renamed from or to it): the chain's `inputPathHits` exempts the manifest because the skeleton hash governs it after `H0` (F7), so the script lists it explicitly; without that rule such a PR would break `chainOk` yet not appear in `M_blocking` (deepseek and kimi B1 at `c2ba3ee2`, MEASURED). The script's single declared list is `M_PATH_RULES` (`exact` = the `INPUT_EXACT` files `_docs/separation/ah-c2-c14-declared.json`, `_docs/separation/ah-c2-c14-declared-guards.json`, `_docs/separation/AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md`, `_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md` plus the manifest; `prefixes` = `_docs/separation/`; mailbox prefix `_docs/agent-mailbox/`), and a unit test asserts that this document names every entry;
- any Clinic PR that modifies or deletes an existing `_docs/agent-mailbox/` file (`R1_MAILBOX_RECORD_MUTATED`); additions there are allowed.
- fail-closed file lists (follow-up PR `claude/h0m-blocking-failopen`): a Clinic PR whose listed files do not match the `changed_files` count of the PR (empty listing while `changed_files` > 0, short or long listing, or `changed_files` missing) is `UNKNOWN_FILES`: it counts as blocking (exit 1, reason printed) and is never read as clean, and `--deferred` can never remove it (the deferral is ignored with a printed note; a deferral names a PR whose content is known and accepted); a `renamed` entry without a string `previous_filename` is `UNKNOWN_FILES` too (the old path is hidden); a listing that reaches the API cap of 3000 files stays an ERROR (exit 3). Named inputs and evidence files are read from the manifest on `main` (read-only `gh api` contents calls; an unreadable manifest or evidence file is an ERROR, a genuine 404 evidence file (gh stderr `Not Found (HTTP 404)`; any 403, 5xx or timeout is an ERROR) or a non-JSON record is skipped as the chain does, and a manifest without a `rows` array is an ERROR; a new evidence file a PR registers is conservatively counted as blocking). Renames follow the chain's `--no-renames` view: the new path is an addition and the old path a deletion, so a rename into `_docs/agent-mailbox/` from outside the mailbox is not a mutation, while a rename of an existing mailbox file (either direction) is `R1_MAILBOX_RECORD_MUTATED`.

Evaluate at F0 by the script `scripts/separation/h0-m-blocking.mjs` (section 6, step G1; it lists every open PR of the four keys live, reads each Clinic PR's file list, applies exactly the rules above through the chain's own path functions, fails closed on an unreadable file list, and exits 1 while `M_blocking` is non-empty). The static table in 1.3 is an informational snapshot, never the gate (kimi B5):

| Condition | Result |
|---|---|
| `M_blocking` = PRs in `M` that are neither merged nor deferred in writing (an ANSWER quoting `H0_MERGE_OR_DEFER_LIST` section 2 rows) is empty, AND the C12-code gate (1.2) is MET | **H0 now.** One SSO-1 evidence set, no re-run. |
| `M_blocking` empty, C12 gate NOT met, SSO-1 otherwise READY (650, 981, 1037, 1044 merged, plan review in, G-2 permission set, window grant) | **H0 now without C12 code; name `H1` for C12 in the same ANSWER** (1.4). |
| `M_blocking` non-empty | **No freeze.** Land or defer in writing, re-evaluate. Never freeze with an open `M_blocking` PR. |

Today (LIVE-READ 15:30Z, script output) `M_blocking` is non-empty (20 PRs at that read, 21 once this PR is counted; the live G1 output is authoritative, 1.3), so the result is **no freeze yet; the plan of record is H0 after the bounded batch**.

### 1.2 C12-code gate (measurable, restated from `H0_MERGE_OR_DEFER_LIST` section 4 step 3)

Live status 15:30Z (LIVE-READ): BC 276 and Marketplace 752 are merged; workspace 660 is still an open draft, so the gate is not yet met on that item. The text below is the original wording.

All of: BC 273/275/272 merged (they are; LIVE-READ) and the slice-2 chain open with `ci-required` green at exact heads: BC 276 (test only), Marketplace 752 (Q-794 slice 3 = Marketplace snapshot-only owner entry plus the BC `0.110.0` pin; slice 2 BC part is 276), workspace 660; non-author APPROVE at those exact heads (a rebase voids it); G5 J2 design APPROVE at its head (Q-815, Clinic 1047 merged 13:00Z, `0a530548`); designated TEST environment decided (Q-819); S04 PR list fixed (Clinic 1054 merged, 1045 merged). Evaluated by the coordinator when the ready set is done; no date.

### 1.3 Why not freeze now (LIVE-READ 30 Dec 15:30Z; informational snapshot, G1 is the gate)

Merged since the 13:04Z table: Marketplace 747, 750, 749, 752 (`main` now `531602fa3ce0`; 752 at 14:41Z), provider-services 204 (`main` now `3d68e7203f11`, no open PR), backend-components 277, 279, 280 (`main` now `4b58270a8de5`, package version still `0.110.0` although `src/relationships/**` changed in 280: the pin is the SHA, never the version), Clinic 1055, 1060, 1061, 1063 (`main` `0ad8d77e5`, docs commits after). `h0-m-blocking.mjs` at 15:30Z printed `M_blocking count: 20`:

| Key | Open PRs in `M` | Note |
|---|---|---|
| marketplace | 748, 726, 706, 581 (all draft) | defer in writing or land; none is on the C12 path after 752 |
| provider-services | none | clear |
| backend-components | 255, 240, 177, 141 (all draft) | defer in writing; BC 276 (the C12 BC part) merged 13:31Z, so no open BC PR is on the C12 path |
| clinic, code (outside `_docs/`) | 1064, 1062, 1057 (drafts; 1065 was listed at 15:30Z and merged at 15:34:04Z, so it is no longer open), 998, 997, 996, 995 (Q-431, held for after H0 by their own text), 981 | 981 is the owner-map critical path; drafts are claimed by the owners in the queue |
| clinic, `_docs/separation/` | 1051, 1041, 1038 (also 1057 and 1062 touch inputs) | merge before F1 (P4) or defer in writing |

At least eight non-Clinic PRs were open at the earlier read and four still are, so freezing today would force `H1` for every one that merges later. That is the failure the chain refuses and the verifier reports as `STALE MOVED_REMOTE`.

### 1.4 When `H1` is allowed (exception, justified once)

`H1` is named only if the second row of 1.1 applies, in the ANSWER that names `H0`, and states: which repo keys C12 will move (expected `marketplace` and `backend-components` only if a further C12 PR is still open at that time: 752 and 280 are merged, so the expected set may be empty; workspace is not a key), that C4 must be regenerated at `H1` (F3 to F11, cheap: 152/0/0 inputs), and that every C12 non-Clinic PR that is deferred from `H0` is named in the deferral ANSWER as deferred from `H0` AND to be merged to produce `H1` (merging it earlier moves `marketplace` or `backend-components` live `main` away from `candidate.repos` and trips strict `MOVED_REMOTE` on every criterion that applies to that repo; deepseek and kimi note). `H1` is a fresh cycle `H0'`, `T'` with its own registration commit and C4 regeneration, never a manifest edit after `H0` outside F7 (deepseek). That C9/C10 evidence taken at `H0` is invalidated only by the section 6 rule of `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md` (not blanket). Whether the verifier accepts one criterion (C12) bound to a later head set than C1 to C11 is UNVERIFIED: the manifest holds one `candidate.repos` set, so evidence at `H1` replaces the set and every criterion not re-evidenced goes `STALE STALE_HEAD`. Plan for a full re-bind, not a partial one.

### 1.5 Why H0-delayed is preferred (ANALYSIS)

An idle wait is free (no deadline; the 31 Dec 22:30:11Z time is the expiry of the old 28 Dec record, which already earns nothing). An early freeze converts that into a second C4 cycle and a repeat founder sitting for SSO-1 evidence. The criterion above bounds the wait by measurable states.

## 2. Immutable candidate manifest format

The manifest is the set of values the coordinator writes in the single registration commit (F7), plus a derived record file for reviewers. Nothing else is writable between `H0` and `T` (runbook section 5).

### 2.1 Registered fields (CODE-READ: `ah-c2-manifest.json`, `candidate.repos.<key>.sha`)

| Field | Value | Rule |
|---|---|---|
| `candidate.repos.clinic.sha` | `H0` (40 hex) | Clinic `main` at F1; ancestor of `T`; only docs-only changes after |
| `candidate.repos.marketplace.sha` | `MP` (40 hex) | `main` at F1; equal at F11 |
| `candidate.repos.provider-services.sha` | `PS` (40 hex) | equal at F11 |
| `candidate.repos.backend-components.sha` | `BC` (40 hex) | equal at F11 |
| `rows[id=4].evidence` | one ref to the new `evidence/c4-non-owned-accounted-<suffix>.json` plus sha256 | old ref dropped |

### 2.2 Derived freeze record (reviewer aid; a mailbox file, never a repo-registered input)

Mailbox ANSWER from the coordinator at F2/F12, front matter plus this JSON block (keys in this order, UTF-8, LF):

```json
{
  "manifestVersion": 1,
  "freezeId": "H0",
  "frozenAtUtc": "<UTC of F1, ends in Z>",
  "repos": {
    "clinic":              { "repo": "mshall/kiorly-clinic",             "sha": "<H0>", "role": "candidate-docs-only-ancestor" },
    "marketplace":         { "repo": "mshall/kiorly-marketplace",        "sha": "<MP>", "role": "candidate-strict" },
    "provider-services":   { "repo": "mshall/kiorly-provider-services",  "sha": "<PS>", "role": "candidate-strict" },
    "backend-components":  { "repo": "mshall/kiorly-backend-components", "sha": "<BC>", "role": "candidate-strict" }
  },
  "informational": { "workspace": "<4ccea5df... at F1, not a key>" },
  "dependencies": {
    "backendComponentsVersion": "<package.json version at BC; 0.110.0 at 4b58270a8de5>",
    "marketplaceLibsLockPlatformRef": "<libs.lock.json platform.ref and version at MP; 0.110.0 / fc24ffd7 on Marketplace main 531602fa3ce0 since PR 752 merged 14:41Z (LIVE-READ)>",
    "providerLibsLockPlatform": "<same read at PS>",
    "c4Inputs": {
      "schema":  { "path": "apps/api/prisma/schema.prisma @PS", "sha256": "<F3>" },
      "owners":  { "path": "src/model-databases.json @BC",      "sha256": "<F3>" },
      "claim":   { "path": "_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md @H0", "sha256": "<F3>" }
    },
    "c9c10MigrationVersions": "<regenerated head set document, same four SHAs>"
  },
  "preconditions": { "mergedPrs": ["<repo>#<n>@<merge sha>"], "deferredInWriting": ["<repo>#<n>"] },
  "manifestHash": "<sha256, see 2.3>"
}
```

### 2.3 Manifest hash

`manifestHash` = lowercase hex SHA-256 of the canonical JSON of the object above with the `manifestHash` key removed: keys sorted lexicographically at every level, no whitespace, UTF-8, no trailing newline. Reference command (section 6, step G3). It is a reviewer and audit aid only: the verifier does not consume it, so a mismatch is a stop condition for the freeze executor, never an input to MET. The 12-hex value `ah-c2-verify.mjs` prints as "manifest" (for example `27bc94989a2c`) is a different digest, of `ah-c2-manifest.json`; record both, do not conflate.

### 2.4 Immutability

After F7 and until closure: no edit to `candidate.repos.*.sha`, no second registration commit that changes them (that is `H1`, a new `freezeId`), no edit to the freeze ANSWER (a correction is a new ANSWER file; the chain refuses a modified mailbox file, `R1_MAILBOX_RECORD_MUTATED`).

## 3. Change-control rules

### 3.1 What invalidates what (after `H0` is announced)

| Change | Effect | Retest |
|---|---|---|
| Any non-Clinic key `main` moves (any path) | `MOVED_REMOTE` for every criterion applying to that repo; C4 candidate no longer equal | **New F1 to F11.** Reuse F4 output only if the three input digests are byte-identical, and say so. Evidence per-criterion by the C9/C10 invalidation table (affected only) |
| Clinic commit outside `_docs/` | chain refuses; `H0` not an acceptable ancestor | Full re-freeze (new `H0`); every Clinic-bound record re-bound |
| Clinic change to ANY path under `_docs/separation/**` (modified, deleted, renamed, or an ADDED file; including this one and the runbooks), to a pinned `INPUT_EXACT` file, or to a `_docs/` path that an evidence record's `command` or `inputs` names | chain `R1_INPUT_PATH_CHANGED` (`inputPathHits`; MEASURED by kimi: an added `_docs/separation/new-note.md` is a hit) | New `H0`, or revert. The ONLY allowed new file under `_docs/separation/` between `H0` and `T` is the new evidence file the head manifest registers in `rows[id=4].evidence` (`addedEvidenceFiles`). `_docs/agent-mailbox/` additions are allowed; modifying or deleting an existing mailbox file is `R1_MAILBOX_RECORD_MUTATED` |
| Clinic diff touching `scripts/separation/*`, `ah-c2-manifest.json` (beyond F7 fields) or `apps/api/prisma/**` | per head-set section 6: all BEFORE/AFTER from the touched tool or schema, plus bound reviews | **Targeted:** only the touched tools' records; byte-identical six tool digests keep records |
| Marketplace diff touching `scripts/ah-c2/**`, lock file, prisma, or Pay ledger/refund/payout/idempotency | C9 BEFORE/AFTER and Pay-side AFTER runtime proof | Targeted C9 retest; C10 unaffected |
| Provider diff touching prisma, identity, consent or membership | C10 BEFORE/AFTER | Targeted C10 retest; C9 unaffected |
| BC diff touching the `@kiorly/platform` surface measured services import (identity, consent, ledger, outbox) | AFTER records depending on that runtime; BEFORE snapshots unaffected | Targeted AFTER only. A version bump alone (for example 0.110.0 to a later) counts if the exports changed |
| BC/MP/PS diff touching none of the above | no evidence invalidated by the head-set rule, but the candidate SHA changed, so the registration (F1 to F11, C4 regeneration) is redone | Redo F1 to F11 including the C4 recompute (F4 may be reused only if the three input digests are byte-identical, per row 1); no runtime criterion retest unless the head-set table requires it; recorded equivalence note listing the changed files |
| Docs/mailbox only on Clinic | none | none; record the new `T` |
| Evidence ages past 72 h (`maxEvidenceAgeHours`) | that record `STALE EXPIRED` | New evidence file plus additive registration commit at the same `H0`; no new `H0` if no verifier input changed |
| Reviewer record at old head (rebased PR) | void | fresh exact-head review |

### 3.2 Targeted vs full retest

Full retest (re-run F3 to F11 and every criterion bound to a moved key) only when a candidate SHA of a non-Clinic key moves or Clinic gets a non-docs commit. Otherwise targeted per 3.1. A "targeted" claim needs the changed-file list and the six tool digests in the note; no list, no targeted claim.

### 3.3 No calendar waits, no repeated freeze without justification

- No soak, cooldown, observation or "wait N days" term anywhere; each gate states a measurable condition (pre-launch evidence-gates rule; `GLOBAL_AGENT_OPERATING_POLICY` section 15). The only durations are the verifier's own 72 h evidence age and any legal or retention duration, labelled as such.
- A new freeze (`H1`, or a new `H0`) needs a written justification in the ANSWER: the exact moved key and SHAs, the diff file list, the 3.1 row that applies, and why a targeted retest is insufficient. "Convenience", "a PR became ready" or "the old record is about to expire" are not justifications (expiry of the old record loses nothing).
- A freeze is not requested to include a merely-useful PR: it is deferred in writing (`H0_MERGE_OR_DEFER_LIST` section 2) unless it appears in 1.2 or satisfies a criterion.
- Never during a freeze: merge to a key, rebase an in-scope PR, `--theirs`/`--ours`, force-push, edit an existing evidence file, relax a threshold, extend a `validUntilUtc`, edit the launch guard or any gate.

### 3.4 Holds the coordinator asks for (not an agent suspension)

From F1 to F11 (minutes if F3 to F6 were rehearsed): no merge to Marketplace, provider-services or backend-components `main`; no Clinic code merge after `H0` is announced. Other work continues on separate branches (head-set section 6 scope).

## 4. Prerequisites that must hold before F1 (all read-only; restated as gates, not repeated in full)

P1. `M_blocking` empty (1.1). P2. Workspace 650 merged (done, `4ccea5df`), Clinic 981 merged with fresh exact-head reviews, 1037/1039/1044 merged (done). P3. Pre-H0 manifest edit (Q-428 3a: row 4 `verifiers` = kimi `kimi-c4-verifier-20261230-38d8d88a7ceb`, `blocker: null`, final `knownGap`): CODE-READ landed at Clinic `d94f74d60` (kimi and deepseek), re-read at F0. P4. Every `_docs/separation/` file, including this one and the runbooks, merged and final (post-`H0` edits to any of them break chain R1; section 6 step G0 prints the open PRs touching `_docs/separation/`, which must be none). P5. `ip-exposure` green at the four heads (R8 ruling; UNVERIFIED). P6. Old record untouched.

## 5. Open items (UNVERIFIED, read at F0)

1. Whether 981's reviews exist at its live head `8630f6a4a729ec69feba539c13285a9340b20321` (LIVE-READ; not draft, CLEAN; earlier `3c38a632` is stale, fresh exact-head reviews are needed).
2. Resolved: 752 merged as `531602fa3ce0` at 14:41Z; no open question remains (kept for traceability).
3. Whether workspace belongs in the C9/C10 head set (kept `informational`).
4. Whether the verifier accepts a manifest hash field in a mailbox ANSWER (it ignores it; the front matter fields in section 6 F6 are what it parses).
5. Resolved: 747 merged (`bc986634`, 14:02Z) and then 752 merged (`531602fa`) with pin 0.110.0; Marketplace `libs.lock.json` is `0.110.0` / `fc24ffd7` (LIVE-READ).

## 6. Executor command list (NOT executed; run by the coordinator only after the independent review; `<...>` filled at run time)

Scratch dir: `S=$(mktemp -d)` outside any repo. Run from a fresh absolute worktree of Clinic `origin/main`.

```bash
# G0 sanity: clock, clean worktree, tools present
date -u +%FT%TZ; git fetch origin && git status --short | wc -l
node scripts/separation/ah-c2-verify.mjs --self-test

# G1 / F0: merge-or-defer gate (M_blocking), read-only, computed live (rules of 1.1).
# Exit contract: exit 0 = M_blocking empty; exit 1 = non-empty or any UNKNOWN_FILES PR present, never deferrable (STOP); exit 2 = bad input (malformed --deferred); exit 3 = ERROR, fail closed on any gh failure, non-JSON, truncation or partial list (STOP, never read as empty). Only exit 0 with "M_blocking count: 0" passes.
node scripts/separation/h0-m-blocking.mjs --deferred <repo#n[@head40hex],...>   # every in-M PR must be merged or named in a written deferral ANSWER (exact repo#number, plus head if the deferral binds one)
echo rc=$?                                                                       # must be 0 and print "M_blocking count: 0"
# Deferred report. ONE deferral source per run: with --register <C04_DEFERRAL_REGISTER.json> the register itself is the deferral set (every entry bound to its recorded head); without it --deferred is the set (unchanged). --deferred together with --register is refused (exit 2, "bad input: --deferred and --register are mutually exclusive"): two sources could disagree. With neither flag the output is unchanged. Report lines print BEFORE the final "M_blocking count" line, which stays last, and always agree with the blocking list and the exit code.
node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json
#   DEFERRED VALID <repo>#<n>@<8hex> class=<CLASS> in_blocking=<yes|no>          open, live head equals the recorded head: the entry defers (in_blocking=yes only for an UNKNOWN_FILES PR, which is never deferrable)
#   DEFERRED VOIDED <repo>#<n> recorded=<8hex> live=<8hex> class=<CLASS> in_blocking=yes   head moved: the entry does NOT defer, the PR is listed as BLOCKING and the exit code is 1
#   DEFERRED NOT_OPEN <repo>#<n> recorded=<8hex> class=<CLASS>                    named in the register but not an open PR (merged, closed or never opened); never counted as valid
#   DEFERRED totals: in_M=<n> valid=<n> voided=<n> not_open=<n> blocking=<n>      valid counts open PRs with a matching head even when the PR is not in M (for example a docs-only Clinic PR: valid=1 in_M=0)
# CLASS is a fixed code: the register subclass when it is HOLD-AND-MERGE-LATER or NEVER-MERGE-RED-VEHICLE, else class=OTHER (a missing or non-string subclass is an invalid entry); with --deferred and no register class=UNRECORDED (an unbound repo#n entry is VALID while the PR is open). The register's free-text reason, expiry_condition and owner are never printed (see the register for them).
# --json prints ONE object instead of the human lines: { exit, totals, blocking: [{pr, head, draft, unknown}], deferred: [{pr, status, class, recorded_head, live_head, in_blocking}] } (fixed fields only, no reasons, same exit codes). Exits 2 and 3 print plain text, not JSON (fail closed by exit code).
# A malformed register (unreadable, not JSON, wrong schema, invalid or duplicate entry) exits 2 with exactly "bad input: register <REGISTER_UNREADABLE|REGISTER_NOT_JSON|REGISTER_SCHEMA|REGISTER_ENTRY_INVALID>" and prints no blocking list (fail closed).
gh pr view 981 -R mshall/kiorly-clinic --json state,mergeStateStatus,headRefOid

# G2 / F1: read the four heads in one loop, record UTC
for r in kiorly-clinic kiorly-marketplace kiorly-provider-services kiorly-backend-components; do
  echo -n "$r "; gh api repos/mshall/$r/commits/main --jq .sha; done | tee $S/heads.txt; date -u +%FT%TZ
gh api repos/mshall/kiorly-workspace/commits/main --jq .sha                        # informational only

# G2b dependency versions at those SHAs
gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-backend-components/contents/package.json?ref=<BC>" | grep '"version"'
gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-marketplace/contents/libs.lock.json?ref=<MP>" | grep -A3 '"platform"'
gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-provider-services/contents/libs.lock.json?ref=<PS>" | grep -A3 '"platform"'   # path CODE-READ at PS d236340c (repo root); expected-found: a missing file is a STOP

# F2: coordinator mailbox ANSWER with H0, MP, PS, BC and the section 2.2 record; scripts/mailbox-notify.sh <file>. From here no Clinic code merges.

# F3 / F4: fetch the three C4 inputs read-only at the frozen refs, hash, recompute
gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-provider-services/contents/apps/api/prisma/schema.prisma?ref=<PS>" > $S/schema.prisma
gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-backend-components/contents/src/model-databases.json?ref=<BC>" > $S/model-databases.json
gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-clinic/contents/_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md?ref=<H0>" > $S/claim.md
shasum -a 256 $S/schema.prisma $S/model-databases.json $S/claim.md
node scripts/separation/ah-c2-c4-independent.mjs --schema $S/schema.prisma --owners $S/model-databases.json --claimed $S/claim.md --claimed-count 152 --names --json $S/c4.json   # expect nonOwned 152, unmapped 0, diff 152/0/0, else STOP

# G3: manifest hash of the section 2.2 record (jq without manifestHash, canonical)
jq -S -c 'del(.manifestHash)' $S/freeze-record.json | tr -d '\n' | shasum -a 256

# F4b: build the evidence ENVELOPE (c4.json is a tool report, not the envelope; kimi B2). New file in a worktree, NEW suffix, never 20261228.
#   _docs/separation/evidence/c4-non-owned-accounted-<suffix>.json  with the fields of ah-c2-evidence-record.mjs validateRecord for row 4:
#   criterion 4, kind MEASURED, environment LOCAL or CI, command (only scripts/separation/... plus non-_docs scratch paths: never a mutable _docs/separation/... path,
#   because namedInputsOf freezes every _docs/... token of `command` as a verifier input), expected == actual (non-empty), skipped 0,
#   measured {unowned_models:0, transitional_without_expiry:0, transitional_count:149, contract_count:3, non_owned_total:152},
#   shaSet {"clinic":"<H0>"}, executedAtUtc = F4 time, validUntilUtc > executedAtUtc and at most +72h (unexpired at the F11 --now).
#   Field list and example: Q383_H0_REFREEZE_OPS_READY section 3 R6; copy the field layout from the existing 20261228 record, change nothing else.
# F5: check, dry-run register (NO --write; --write would PUSH beside the old ref, contradicting 2.1 "old ref dropped")
node scripts/separation/ah-c2-evidence-record.mjs check _docs/separation/evidence/c4-non-owned-accounted-<suffix>.json
node scripts/separation/ah-c2-evidence-record.mjs register _docs/separation/evidence/c4-non-owned-accounted-<suffix>.json

# F6: kimi independent recompute, then a NEW Clinic mailbox ANSWER on origin/main BEFORE F7, with this exact front matter:
#   type: ANSWER | criterion: 4 | review-repo: clinic | review-reviewer: kimi | review-session: kimi-c4-verifier-20261230-38d8d88a7ceb
#   review-verdict: APPROVE (only after kimi's independent recompute passes and evidence-record check rc 0) | bound-head: <H0> | review-head: <H0>
#   The F7 commit is made on an origin/main that already contains this file, so <T> contains it for ah-c2-reviews-from-mailbox.mjs --ref <T>.

# F7: ONE registration commit (coordinator): four candidate shas (candidate.repos.clinic.sha = <H0>, NOT <T>) + rows[id=4].evidence REPLACED by the one-element array
#     [{"file": "...c4-non-owned-accounted-<suffix>.json", "sha256": "<from F5>"}] (hand edit, not `register --write`) + the new evidence file; nothing else.
# Structural check, not a literal listing (other agents add mailbox files continuously between F1 and F7; kimi B4):
git diff --name-status <H0>..HEAD > $S/f7.txt
#   (a) no changed path outside _docs/;  (b) the only M path is _docs/separation/ah-c2-manifest.json, no D, no type change;
#   (c) every A path is _docs/agent-mailbox/*.md or the single new C4 evidence file, and the F6 ANSWER file name is among them;
#   (d) jq '.rows[]|select(.id==4)|.evidence|length' _docs/separation/ah-c2-manifest.json  prints 1 and its sha256 equals the F5 value.
#   Any other result: STOP.

# F8 to F11: chain, reviews, closure, verifier at one injected --now
node scripts/separation/ah-c2-registration-chain.mjs --repo-dir . --h0 <H0> --head <T> > $S/chain.json; echo rc=$?
node scripts/separation/ah-c2-registration-chain.mjs --repo-dir . --verify $S/chain.json; echo rc=$?   # expect rc=0 and stdout "OK: registration-only descendant"; --repo-dir is required even with --verify (deepseek B1, kimi B1)
printf '{"clinic":"<T>","marketplace":"<MP>","provider-services":"<PS>","backend-components":"<BC>"}' > $S/heads.json
node scripts/separation/ah-c2-reviews-from-mailbox.mjs --ref <T> --source origin/main > $S/reviews.json
node scripts/separation/ah-c2-closure-run.mjs --repo-dir . --h0 <H0> --ref <T> --source origin/main --reviews $S/reviews.json --heads $S/heads.json --now <UTC>
node scripts/separation/ah-c2-verify.mjs --reviews $S/reviews.json --remote-heads $S/heads.json --registration-chain $S/chain.json --now <same UTC>
for r in kiorly-marketplace kiorly-provider-services kiorly-backend-components; do echo -n "$r "; gh api repos/mshall/$r/commits/main --jq .sha; done   # must equal MP, PS, BC (strict)

# F12: mailbox ANSWER with the outputs; scripts/mailbox-notify.sh <file>
```

Stop conditions: runbook section 8/9 unchanged, plus a `manifestHash` mismatch, a non-empty `M_blocking`, an F7 structural-check failure, or a non-Clinic head differing between G2 and the last line above.

## 7. Status and non-claims

Implementation: docs BUILT; `h0-m-blocking.mjs` FIXTURE_TESTED (34 unit tests, red first, `node --test scripts/separation/h0-m-blocking.test.mjs`) and run read-only once against the live repos (output in 1.3). TEST: NOT_RUN. LIVE: NOT_DEPLOYED. Review: revision 2 needs a fresh non-author review (kimi, deepseek, `claude-independent-reviewer`); the verdicts at `1ba4e6d7` do not carry over. Claims no freeze, no SHA choice, no MET. Other commands in section 6 were read from the code and sibling runbooks, not executed.

## 8. Review findings and where they are closed (revision 2)

| Finding | Source | Fix in this revision |
|---|---|---|
| F8 `--verify` without `--repo-dir` exits 2 | deepseek B1, kimi B1 | section 6 F8 now `--repo-dir . --verify ...; echo rc=$?` with expected `rc=0` and `OK: registration-only descendant` |
| No evidence envelope between F4 and F5 | kimi B2 | new step F4b with the validated field list; F5 `register` stays dry-run; F7 replaces `rows[id=4].evidence` by hand |
| Added files under `_docs/separation/` are not allowed | kimi B3 | 1.1 and 3.1 row 3 restated; only the manifest-registered new evidence file is exempt; `command`/`inputs` `_docs/` paths are frozen too |
| F7 "mailbox A only" is false on a live repo | kimi B4 | structural check (a) to (d); F6 ANSWER must precede F7; `candidate.repos.clinic.sha = H0` |
| G1 classifier missed `ah-c2-manifest.json`; stale section 5, 2.2, test count and exit codes | deepseek B1/B2 and kimi at `c2ba3ee2` | `M_PATH_RULES` lists the manifest explicitly (tests: added, modified, removed, renamed), doc names every entry, section 5/2.2/1.3 refreshed, 22 tests, exit 0/1/2/3 contract stated in G1 (revision 3 of the PR) |
| G1 not scripted; misses PRs opened after the snapshot | kimi B5 | `scripts/separation/h0-m-blocking.mjs` plus tests; 1.3 relabelled as snapshot |
| H1 wording; row 8 vs 3.2; deferral text; P3/P4; `libs.lock.json` path | kimi and deepseek non-blocking | 1.4, 3.1 row 8, P3, P4, G2b updated |
