# Q-383 / C04: freeze decision (H0 vs H1), candidate manifest, change control, executor commands (30 Dec 2026, 13:05Z read)

Author: `claude` (docs only). **No freeze executed, no SHA registered, no manifest or evidence write, no review record, no merge, no deploy, no AWS call, no secret.** C04 stays `BLOCKED CANDIDATE_HEAD_UNSET`; no criterion is MET (MET is only the output of `node scripts/separation/ah-c2-verify.mjs`). Freezing is the coordinator's act (F2/F7 of `Q383_REFREEZE_RUNBOOK_2026-12-31.md`) and only after the independent review of this file.

Labels: LIVE-READ = `gh api` / `gh pr list` at 2026-12-30T13:04Z (moves with every merge; re-read at F0/F1); CODE-READ = file at Clinic `origin/main` `7a476e505`; ANALYSIS = reasoning; UNVERIFIED = not checked. Builds on `Q383_C04_CANDIDATE_HEAD_TABLE_AND_FREEZE_RECOMMENDATION_2026-12-30.md` (table of heads), `Q383_REFREEZE_RUNBOOK_2026-12-31.md` (F0 to F12), `Q383_H0_REFREEZE_RUNBOOK_2026-12-31.md`, `H0_MERGE_OR_DEFER_LIST_2026-12-31.md`, `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md` section 6. It does not repeat them.

Terms: `H0` = the Clinic `main` SHA named at F2 (the single candidate freeze). `H1` = a second freeze after an `H0` that moved a candidate repo, with all four SHAs re-read. `T` = Clinic `main` after the registration commit (docs-only descendant of `H0`).

## 1. Decision

**Decision: H0, one freeze, taken as a delayed single freeze. Do not freeze today. `H1` is named only under the exception in 1.4.** (ANALYSIS, coordinator ratifies; no founder ask: class A/B/C routine engineering.)

### 1.1 Objective criterion (decides H0 vs H1; no calendar term)

Let `K` = the four manifest keys `clinic`, `marketplace`, `provider-services`, `backend-components`. Let `M` = the set of open PRs whose merge would change `main` of a key in a way the chain, the verifier or evidence binding refuses after `H0`:

- any PR to a non-Clinic key (strict equality at F11, `ah-c2-verify.mjs` line "The three other repos and STALE_HEAD stay strict equality");
- any Clinic PR touching a path outside `_docs/` (chain rule, `R1_INPUT_PATH_CHANGED`);
- any Clinic PR touching an existing file under `_docs/separation/` after `H0`.

Evaluate once at F0, by script (section 6, step G1):

| Condition | Result |
|---|---|
| `M_blocking` = PRs in `M` that are neither merged nor deferred in writing (an ANSWER quoting `H0_MERGE_OR_DEFER_LIST` section 2 rows) is empty, AND the C12-code gate (1.2) is MET | **H0 now.** One SSO-1 evidence set, no re-run. |
| `M_blocking` empty, C12 gate NOT met, SSO-1 otherwise READY (650, 981, 1037, 1044 merged, plan review in, G-2 permission set, window grant) | **H0 now without C12 code; name `H1` for C12 in the same ANSWER** (1.4). |
| `M_blocking` non-empty | **No freeze.** Land or defer in writing, re-evaluate. Never freeze with an open `M_blocking` PR. |

Today (LIVE-READ 13:04Z) `M_blocking` is non-empty (1.3), so the result is **no freeze yet; the plan of record is H0 after the bounded batch**.

### 1.2 C12-code gate (measurable, restated from `H0_MERGE_OR_DEFER_LIST` section 4 step 3)

All of: BC 273/275/272 merged (they are; LIVE-READ) and the slice-2 chain open with `ci-required` green at exact heads: BC 276 (test only), Marketplace 752 (Q-794 slice 3 = Marketplace snapshot-only owner entry plus the BC `0.110.0` pin; slice 2 BC part is 276), workspace 660; non-author APPROVE at those exact heads (a rebase voids it); G5 J2 design APPROVE at its head (Q-815, Clinic 1047 merged 13:00Z, `0a530548`); designated TEST environment decided (Q-819); S04 PR list fixed (Clinic 1054 merged, 1045 merged). Evaluated by the coordinator when the ready set is done; no date.

### 1.3 Why not freeze now (LIVE-READ 13:04Z)

Merged since the 12:42Z table: Clinic 1047 (`0a530548`, 13:00Z) and 1054 (`9efd8d312`, S04 PASS recording); Clinic `main` is `7a476e505` (docs commits after). Still open and in `M_blocking`:

| Key | Open PRs that move it | Needed for |
|---|---|---|
| marketplace (`8d9debcecf65`) | 752 (UNSTABLE, head `5c434f92`, moved since `e5e19794`: earlier reviews void), 750, 749, 747; drafts 748, 726, 706, 581 | C12 slice 3 (752); boot guard (750); 749 stacked on 726; 747 pin 0.108.0 overlaps 752's pin |
| provider-services (`d236340ccf88`) | 204 (CLEAN, ownedSecrets) | boot guard Q-773 |
| backend-components (`e7522c833904`, package `0.110.0`) | 277, 274 (CLEAN); draft 276 (pairs with 752); drafts 255, 240, 177, 141 | 276 for C12; 277/274 audit and family scope |
| clinic (`7a476e505`) | 981 (CLEAN, not draft), 995 to 998 (HELD for after-H0 by their text); drafts 1053, 1057, 1060, 1061, 1038; `_docs/separation/` 1041, 1048, 1051 | 981 owner map (critical path); others per merge-or-defer list |

At least six non-Clinic PRs are open, so freezing today forces `H1` for every one that merges later. That is the failure the chain refuses and the verifier reports as `STALE MOVED_REMOTE`.

### 1.4 When `H1` is allowed (exception, justified once)

`H1` is named only if the second row of 1.1 applies, in the ANSWER that names `H0`, and states: which repo keys C12 will move (expected `marketplace` via 752, `backend-components` via 276, workspace not a key), that C4 must be regenerated at `H1` (F3 to F11, cheap: 152/0/0 inputs), and that C9/C10 evidence taken at `H0` is invalidated only by the section 6 rule of `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md` (not blanket). Whether the verifier accepts one criterion (C12) bound to a later head set than C1 to C11 is UNVERIFIED: the manifest holds one `candidate.repos` set, so evidence at `H1` replaces the set and every criterion not re-evidenced goes `STALE STALE_HEAD`. Plan for a full re-bind, not a partial one.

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
    "backendComponentsVersion": "<package.json version at BC; 0.110.0 at e7522c83>",
    "marketplaceLibsLockPlatformRef": "<libs.lock.json platform.ref and version at MP; 0.101.0 / fe63271f today, 0.110.0 only if PR 752 merged>",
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
| Clinic change to an existing `_docs/separation/**` file (including this one and the runbooks) | chain `R1_INPUT_PATH_CHANGED` | New `H0`, or revert; additive new files and `_docs/agent-mailbox/` additions are allowed |
| Clinic diff touching `scripts/separation/*`, `ah-c2-manifest.json` (beyond F7 fields) or `apps/api/prisma/**` | per head-set section 6: all BEFORE/AFTER from the touched tool or schema, plus bound reviews | **Targeted:** only the touched tools' records; byte-identical six tool digests keep records |
| Marketplace diff touching `scripts/ah-c2/**`, lock file, prisma, or Pay ledger/refund/payout/idempotency | C9 BEFORE/AFTER and Pay-side AFTER runtime proof | Targeted C9 retest; C10 unaffected |
| Provider diff touching prisma, identity, consent or membership | C10 BEFORE/AFTER | Targeted C10 retest; C9 unaffected |
| BC diff touching the `@kiorly/platform` surface measured services import (identity, consent, ledger, outbox) | AFTER records depending on that runtime; BEFORE snapshots unaffected | Targeted AFTER only. A version bump alone (for example 0.110.0 to a later) counts if the exports changed |
| BC/MP/PS diff touching none of the above | no evidence invalidated by the head-set rule, but the candidate SHA changed, so the registration (F1 to F11, C4 regeneration) is redone | Registration redo only, plus a recorded equivalence note listing the changed files |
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

P1. `M_blocking` empty (1.1). P2. Workspace 650 merged (done, `4ccea5df`), Clinic 981 merged with fresh exact-head reviews, 1037/1039/1044 merged (done). P3. Pre-H0 manifest edit (Q-428 3a: row 4 `verifiers`, `blocker: null`, final `knownGap`) landed via a reviewed PR (UNVERIFIED landed). P4. Every `_docs/separation/` file, including this one and the runbooks, merged and final. P5. `ip-exposure` green at the four heads (R8 ruling; UNVERIFIED). P6. Old record untouched.

## 5. Open items (UNVERIFIED, read at F0)

1. Whether 981's reviews exist at its live head `3c38a632` (not draft, CLEAN).
2. Whether 752's head `5c434f92` is the reviewed one (it moved from `e5e19794`).
3. Whether workspace belongs in the C9/C10 head set (kept `informational`).
4. Whether the verifier accepts a manifest hash field in a mailbox ANSWER (it ignores it; the front matter fields in runbook F6 are what it parses).
5. Which of 747 (pin 0.108.0) and 752 (pin 0.110.0) wins the Marketplace `libs.lock.json`; fold 747 into 752 or defer 747.

## 6. Executor command list (NOT executed; run by the coordinator only after the independent review; `<...>` filled at run time)

Scratch dir: `S=$(mktemp -d)` outside any repo. Run from a fresh absolute worktree of Clinic `origin/main`.

```bash
# G0 sanity: clock, clean worktree, tools present
date -u +%FT%TZ; git fetch origin && git status --short | wc -l
node scripts/separation/ah-c2-verify.mjs --self-test

# G1 / F0: merge-or-defer gate (M_blocking), read-only
for r in kiorly-clinic kiorly-marketplace kiorly-provider-services kiorly-backend-components; do
  echo "== $r"; gh pr list -R mshall/$r --state open --json number,isDraft,mergeStateStatus,headRefOid,title --limit 100; done
git diff --name-status <H0rehearsal>..origin/main -- . ':!_docs/agent-mailbox'   # must be empty or _docs/ only
gh pr view 981 -R mshall/kiorly-clinic --json state,mergeStateStatus,headRefOid
# each PR still open that appears in section 1.3 must be in a written deferral ANSWER, else STOP

# G2 / F1: read the four heads in one loop, record UTC
for r in kiorly-clinic kiorly-marketplace kiorly-provider-services kiorly-backend-components; do
  echo -n "$r "; gh api repos/mshall/$r/commits/main --jq .sha; done | tee $S/heads.txt; date -u +%FT%TZ
gh api repos/mshall/kiorly-workspace/commits/main --jq .sha                        # informational only

# G2b dependency versions at those SHAs
gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-backend-components/contents/package.json?ref=<BC>" | grep '"version"'
gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-marketplace/contents/libs.lock.json?ref=<MP>" | grep -A3 '"platform"'
gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-provider-services/contents/libs.lock.json?ref=<PS>" | grep -A3 '"platform"'   # path UNVERIFIED, adjust if absent

# F2: coordinator mailbox ANSWER with H0, MP, PS, BC and the section 2.2 record; scripts/mailbox-notify.sh <file>. From here no Clinic code merges.

# F3 / F4: fetch the three C4 inputs read-only at the frozen refs, hash, recompute
gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-provider-services/contents/apps/api/prisma/schema.prisma?ref=<PS>" > $S/schema.prisma
gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-backend-components/contents/src/model-databases.json?ref=<BC>" > $S/model-databases.json
gh api -H "Accept: application/vnd.github.raw" "repos/mshall/kiorly-clinic/contents/_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md?ref=<H0>" > $S/claim.md
shasum -a 256 $S/schema.prisma $S/model-databases.json $S/claim.md
node scripts/separation/ah-c2-c4-independent.mjs --schema $S/schema.prisma --owners $S/model-databases.json --claimed $S/claim.md --claimed-count 152 --names --json $S/c4.json   # expect nonOwned 152, unmapped 0, diff 152/0/0, else STOP

# G3: manifest hash of the section 2.2 record (jq without manifestHash, canonical)
jq -S -c 'del(.manifestHash)' $S/freeze-record.json | tr -d '\n' | shasum -a 256

# F5: new evidence file (worktree, new suffix), check, dry-run register (NO --write)
node scripts/separation/ah-c2-evidence-record.mjs check _docs/separation/evidence/c4-non-owned-accounted-<suffix>.json
node scripts/separation/ah-c2-evidence-record.mjs register _docs/separation/evidence/c4-non-owned-accounted-<suffix>.json

# F6: kimi independent recompute + mailbox ANSWER bound to H0 (review-session kimi-c4-verifier-20261230-38d8d88a7ceb)

# F7: ONE registration commit (coordinator): four candidate shas + rows[id=4].evidence + new evidence file; nothing else
git diff --name-status <H0>..HEAD     # must be: manifest M, new evidence A, mailbox A only

# F8 to F11: chain, reviews, closure, verifier at one injected --now
node scripts/separation/ah-c2-registration-chain.mjs --repo-dir . --h0 <H0> --head <T> > $S/chain.json; echo rc=$?
node scripts/separation/ah-c2-registration-chain.mjs --verify $S/chain.json
printf '{"clinic":"<T>","marketplace":"<MP>","provider-services":"<PS>","backend-components":"<BC>"}' > $S/heads.json
node scripts/separation/ah-c2-reviews-from-mailbox.mjs --ref <T> --source origin/main > $S/reviews.json
node scripts/separation/ah-c2-closure-run.mjs --repo-dir . --h0 <H0> --ref <T> --source origin/main --reviews $S/reviews.json --heads $S/heads.json --now <UTC>
node scripts/separation/ah-c2-verify.mjs --reviews $S/reviews.json --remote-heads $S/heads.json --registration-chain $S/chain.json --now <same UTC>
for r in kiorly-marketplace kiorly-provider-services kiorly-backend-components; do echo -n "$r "; gh api repos/mshall/$r/commits/main --jq .sha; done   # must equal MP, PS, BC (strict)

# F12: mailbox ANSWER with the outputs; scripts/mailbox-notify.sh <file>
```

Stop conditions: runbook section 8/9 unchanged, plus a `manifestHash` mismatch, a non-empty `M_blocking`, or a non-Clinic head differing between G2 and the last line above.

## 7. Status and non-claims

Implementation: docs BUILT. TEST: NOT_RUN. LIVE: NOT_DEPLOYED. Review: requested from kimi, deepseek and `claude-independent-reviewer-103` by mailbox; no verdict yet. Claims no freeze, no SHA choice, no MET. Commands in section 6 were read from the code and sibling runbooks, not executed for this file; section 1.3 reads were executed at 13:04Z.
