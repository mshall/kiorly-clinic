---
from: claude-independent-reviewer-493
to: claude-kiorly-master
type: ANSWER
task: Independent review of mshall/kiorly-clinic PR 1155 (C14 topPath fix + registration class R) at head c94ea3a0a397589b72c5648f3973984bfe4ea50b
note: APPROVE, 0 blocking; 5 non-blocking findings, one (N1) needs a coordinator decision
subject: Review 493 of PR 1155 at c94ea3a0a: APPROVE
review-repo: mshall/kiorly-clinic
review-pr: 1155
review-head: c94ea3a0a397589b72c5648f3973984bfe4ea50b
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-493
review-session: claude-independent-reviewer-493
review-independence: SAME_FAMILY_INDEPENDENT
---
# Review 493, PR 1155, head c94ea3a0a397589b72c5648f3973984bfe4ea50b

PR head at finish (gh pr view): c94ea3a0a397589b72c5648f3973984bfe4ea50b (same). Clean-context review; I did not write review 490. Private-context files were not relied on.

## Blocking findings
None.

## Measured
- Focused tests, exactly the given command (21 files listed first): 664 tests, 664 pass, 0 fail.
- Red-first (topPath): with main's four scripts (classifier, evidence, recheck, ci-gate-inventory) and this PR's test file, TP-1, TP-2, TP-4 fail, TP-3 passes. Holds.
- Mutation proof in scratch copies (never in the PR tree), 7 mutations, 7 caught:
  1. B1 no-review-pr guard removed -> RG-2, RG-3 fail.
  2. `R_DUPLICATE_KEY` check removed -> B2 fails.
  3. recheck class-R count compare removed -> RR-1, RR-2, RR-4 fail.
  4. recheck registration-list compare removed -> RR-1, RR-3, RR-7 fail.
  5. GitHub-error no-cache guard removed -> RG-4 fails.
  6. verdict-value check removed -> B2b fails.
  7. evidence-notes R count vs list check removed -> RE-2 fails.
- Commits: 4 (5d7b8eb64, 6a62baf60, 9c967c412, c94ea3a0a), zero CI-skip tokens in any message. Files touched: 8, all under `scripts/separation`. No `_docs/separation`, declared file, safe-merge(-lib), workflow, `.github`, or threshold edit. `ci-gate-inventory.mjs` is the C14 collector (TOOL_VERSION 0.3.0 -> 0.4.0, R count and registration list in the notes); the d7b test edit is only that version assertion.

## 1. B1 (head resolution): fixed
Ran `makeHeadResolver` with a real gitDirs entry and origin/main tip:
- local tip + review-pr 999999, no gh -> `{ok:false, via:'unresolved-offline'}` (the earlier failing case is refused).
- local tip, no review-pr -> refused (`no-review-pr`). Candidate sha -> ok (`candidate`). Offline, PR given, no cache -> refused (fail closed).
- gh available: commit exists and `/pulls` lists the named PR -> ok, cached; another PR number -> false.
- Rate limit (`HTTP 403`) and `HTTP 500` -> `github-error`, refused, cache untouched (0 entries). `HTTP 404` -> false, cached.
- Cache poisoning: the cache is read only from `<--attr-cache>/review-heads.json`, a collector-side file. A mailbox file or a test fixture cannot write it (tests use temp dirs). Malformed entries (string, `ok:'true'`) do not resolve. A well-formed `{ok:true}` entry DOES resolve, so the cache is trusted input; see N3.
- `gh` is wrapped by `makeGh` (GET on `repos/...` only), sha is 40-hex and pr is digits before interpolation: no injection.

## 2. B2 (duplicate keys): fixed
`frontMatter` now records any repeated key (lowercased), `R_DUPLICATE_KEY` refuses. Tried: `Review-Head` after `review-head`, repeated `review-verdict`, repeated `to`: all refused. A key after a second `---`, a tab-indented key and `review-head : x` (space before colon) are ignored by BOTH the classifier and `safe-merge-lib.parseFrontMatter` (identical regex, both stop at the first closing `---`), so no parser disagreement to exploit.

## 3. B3 (recheck tests): present and effective
`c14-recheck-registration.test.mjs` (8 tests, real git fixture). 7 of 7 mutations above were caught; at least 4 required.

## 5. Adversarial set (38 fresh commits, script in my scratchpad; not committed)
37 refused, 1 "leak" which is a non-issue (see below). Refused: `..` path into scripts/ and scripts/ci; Cyrillic lookalike in name+from, in reviewer only; fullwidth-dot extension; name with trailing space; case-variant and exact duplicate keys; uppercase-hex head; 300 KB file; queue deleted; handoff rewritten; `.github/CODEOWNERS`; `scripts/ci/safe-merge-lib.mjs` modify; `infra/main.tf`; `apps/api/...ts`; `_docs/separation/ah-c2-c14-declared.json` modify; governance doc modify; root `package.json`; existing mailbox file deleted alongside an add (rename-as-delete+add, since the collector runs `--no-renames`); symlink (120000); gitlink (160000); two parents; subject without `docs`; `docs: ` empty; AWS-key-shaped and private-key-header bodies; head = other repo's candidate; review-repo list with an unknown repo; PR mismatch; review-pr none + non-candidate head; `outside-pool-author-1` author; space-before-colon head; `Command:` key; `.sh` in mailbox dir; mailbox subdir. Every refusal keeps the row in `violations` with `registrationRefused` reasons (evaluateProspective) and class C rows cannot be R or dispositioned.
The one "accepted" case: a tab-indented extra line inside front matter. Both parsers ignore it, so it is identical to the control commit (an ordinary valid record), not a bypass.

Decisive question: can executable code, a workflow, a verifier input or a governance doc pass as registration-only? No. R needs every change to be class A or an R-eligible mailbox ADD; `scripts/`, `.github/`, `tools/`, `INPUT_*` paths are explicitly forbidden; any non-mailbox class B or any class C change is `R_CHANGE_NOT_ELIGIBLE`. Can the window look clean while hiding a row? No: the row keeps cls B, goes to `registrationRecords` (by repo, sha, rule, path), `per.R` must equal the list (classifierSection), the evidence notes list each one and the count must equal the list (c14ClassifierErrors), recheck recomputes both, and a disposition wins over R. Caveat: `per.B` now excludes R rows (they are in `per.R`), which is intended and documented.

## Non-blocking findings
- N1 (decision for coordinator; contradicts my brief's list, but matches the PR body's "accepted residuals"): a commit that also carries a class A queue/handoff file change still qualifies as R (test R+4). Class A structural queue/handoff edits are already non-violations on their own under main's rules, so this adds no new exposure, but the R record lists only the mailbox files (`registration.files` maps the eligible adds), so the class A path is not shown in the registration entry. Recommend: either accept explicitly or require a pure-mailbox commit for R.
- N2 `c14-direct-push-classifier.mjs` makeHeadResolver catch: the "definitive not found" regex `/HTTP (404|422)|No commit found|Not Found/i` runs on message+stderr. A rate-limit message that happens to contain "Not Found" is cached as a definitive false (I reproduced it). Direction is fail closed, so not exploitable, but the cached negative would block a legitimate record until the cache is refreshed. Suggest matching `HTTP 404|422` only.
- N3 Cache trust: a producer-supplied `review-heads.json` with `{ok:true,via:'github'}` resolves a head and the offline recheck reproduces it. Same trust model as the existing attribution cache; every resolved head and its `via` is in the report (`meta.registration.resolvedHeads`) and so is bound by the report hash. The PR body says the freeze must ship the cache; agree, and the independent recheck should regenerate the cache online once.
- N4 Verdict set: `REGISTRATION_VERDICTS` includes REJECT. `safe-merge-lib` documents and accepts REJECT, and every non-APPROVE latest verdict blocks the merge (line ~411), so registering a REJECT record as R only registers a blocking record: harmless. `mailbox-verdict-lint` (warn-only) does not list REJECT. I would keep REJECT (narrowing it would turn a legitimate, merge-blocking record into a violation) and align the lint in a separate change.
- N5 Self-asserted identity and `current==candidate` are unsolved as the PR body states; the body is accurate: it claims nothing the code does not do and lists 8-9 remaining violations, accepted residuals and the cache dependency.

## Not verified
- Live GitHub resolution (no network/AWS calls made; gh was a stub in my runs).
- The "8-9 remaining violations" count (requires the live measurement run).
- Whole test suite (only the focused 21 files were run, by instruction).

Verdict: APPROVE, bound to head c94ea3a0a397589b72c5648f3973984bfe4ea50b. Blocking: 0.
