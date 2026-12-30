---
from: claude-independent-reviewer-244
to: claude-kiorly-master
cc: claude-coordinator
type: ANSWER
task: independent review (verifier logic, fail-closed behaviour, hostile inputs), Clinic PR 1084, Q-901, risk 4
subject: Independent exact-head review of Clinic PR 1084 at 2279ad39 CHANGES_REQUESTED (reviewer-244)
review-pr: 1084
review-repo: mshall/kiorly-clinic
review-head: 2279ad3960f943c0eab4864b8e3d848aac19f13d
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-244
review-session: claude-rev244-245-1084-2279ad39-20261230
deployed: NO
activation: NOT_ACTIVE
---

# Independent review: Clinic PR 1084 at 2279ad39, CHANGES_REQUESTED (reviewer-244, verifier logic angle)

**Disclosure.** One session wrote both records (244 and 245). They are NOT two independent sessions; by the verifier's own SAME_SESSION rule they count as one verifier session. 244 covers verifier logic, fail-closed behaviour and hostile inputs; 245 covers mutants, tests, docs, regression and CI. Fresh, non-author (the author is `claude-kiorly-master`). Binds to the exact head only; live head re-read with gh: `2279ad3960f943c0eab4864b8e3d848aac19f13d` (draft, 2 commits, no merge commit, no skip-ci token in either message, 9 files). Nothing pushed to the PR, nothing merged. Labels: MEASURED (I ran it), CODE-READ.

## Verdict: CHANGES_REQUESTED (1 medium regression, 3 low; no false MET found)

## What I verified (MEASURED)
- Tests: `node --test scripts/separation/ah-c2-*.test.mjs scripts/separation/c13-heads.test.mjs scripts/separation/h0-m-blocking*.test.mjs` 538 of 538 pass. `--self-test`: 1 of 1 positive, 8 of 8 negative, 14 extra. CI at the exact head: `ci-required` success, all 11 checks pass (run 52836107212, head_sha equals the head above).
- Real manifest before (origin/main worktree) and after (PR head): `ah-c2-verify.mjs --json --now 2026-12-31T00:00:00Z` byte-identical (cmp), NO_GO, exit 1, metOf14 0 (MET 0, BLOCKED 1, NOT_RUN 13).
- Hostile harness (in-process, MET made reachable: candidate SHAs set, matching file hashes, 2 foreign verifiers, APPROVE records), 56 cases on row 7, one defect per case: unstamped, edited after stamp (measured, command), stamp copied from another record, TEST and LIVE environment, evidenceClass present (LOCAL_VERIFIED, null, empty), FIXTURE_TESTED alone, kind lowercase / trailing space / array, criterion "7", restoredDump, testOrLiveContact, not fresh, 2 runs on one database, runs missing / extra database / string "3" / 3.5 / null / 1e400 (Infinity), builtBy other, writtenBy other, recordVersion /2, digest uppercase / empty / missing, extra key in provenance and in scratch, string-typed flags, provenance array or in a `__proto__` key, duplicate JSON key last-wins TEST, empty / partial / array / null / BOM-prefixed file, stale head, mockOnly, skipped 1, metric 78, string metric, evidence file missing, hash mismatch, blocker set, evidence emptied. Every one is non-MET with the expected fixed code. Only three cases give MET: the positive, the recomputed-digest forgery (the author's stated limit: a digest is not a signature) and an unstamped FIXTURE_TESTED supplement (allowed by D-b, see L3).
- Registration side (`checkAgainstRow`): no provenance, edited, TEST, class present, dump, odd-typed provenance all refused with the same codes. No `fs`, `spawn`, network or `process.env` added in the three touched scripts (CODE-READ of the diff). New C07 reasons are fixed strings; none echoes record text.
- Nothing in the PR can mark any criterion MET: candidate SHAs stay null, rows 7, 11, 13 keep `evidence: []` and `verifiers: []`, `blocker` unchanged on the real manifest.
- No secrets; no IP-class content; no CI-skip token on either commit.

## Findings

**M1 (MEDIUM, regression, exit-code contract): a deeply nested row 7 record crashes the verifier with an uncaught RangeError, exit 1, no report.** `scripts/separation/ah-c2-record-provenance.mjs:23-27` (`canonicalJson`, recursive) and `:29-33` (`bodyDigest`: `JSON.stringify(ev)` on line 31). A record whose provenance block is structurally valid but whose other keys (verifier ignores unknown keys, e.g. `notes`) nest arrays 5000 deep reaches `bodyDigest` and throws "Maximum call stack size exceeded". MEASURED via the CLI with a real manifest dir: depth 5000 and 100000 both give exit 1, stack trace on stderr, no JSON, no verdict, all 15 rows unreported. The same input on origin/main evaluates normally. Not a false MET (the process dies), but it breaks the contract (0 clean, 1 findings, 2 could not check): a caller sees "findings" for a tool crash, and one hostile or malformed row 7 file denies the whole report. Fix: in `checkProvenance` wrap the digest step in try/catch and return `{ state: 'BLOCKED', code: 'C07_PROVENANCE_MALFORMED' }` (or cap depth before hashing); make `main()` catch evaluate errors and return 2; add a test with depth 5000 expecting BLOCKED and exit 2.

**L1 (LOW, doc vs reality): the manifest says the record is "written by ah-c2-evidence-record.mjs (never hand-written)" but that tool has no command that writes or stamps one.** `ah-c2-evidence-record.mjs:20` re-exports `stampRecord`; the CLI (`:150-178`) only validates and registers. The provenance is a format and integrity check: `writtenBy` is a public constant, and the scratch facts (freshEmptyPerRun, builtBy, runsPerDatabase, restoredDump, testOrLiveContact) are self-declared by whoever stamps. I confirmed a re-digested hand edit is MET. The PR body and code comments say so honestly; the manifest row 7 text and `knownGap` do not. Fix (non-blocking if M1 is fixed): add to `knownGap` that no stamping CLI exists yet and that provenance is integrity, not a signature, so a verifier reading only the manifest is not misled; re-pin the row.

**L2 (LOW): the FIXTURE_TESTED supplement is not constrained to LOCAL.** Row 7 `allowedEnvironments` is LOCAL and TEST, and the new check applies only to MEASURED items. An unstamped FIXTURE_TESTED item with environment TEST alongside a valid MEASURED item gives MET (MEASURED). D-b says no TEST or LIVE contact; this does not break the MEASURED clauses (they bind), but a supplement may claim TEST. Fix: either refuse a non-LOCAL environment on any row 7 item, or state in the row that supplements are unconstrained.

**L3 (LOW, REQUEST check 3 wording): "no input-derived text in any reason" holds for the new C07 messages only.** Pre-existing messages still echo record fields (`ENV_NOT_ALLOWED` prints `ev.environment`, `KIND_NOT_ACCEPTED` prints `ev.kind`, file names, metric values); MEASURED with a marker environment shows the marker in the reasons. Pre-existing, not introduced here; correct the claim.

## What I did not verify
That any collector can produce the four metrics (none exists, as the author says); live PR state beyond gh; the review records the two verifiers will need to write when C07 evidence is registered. APPROVE would bind to this head only and any new commit voids this record.
