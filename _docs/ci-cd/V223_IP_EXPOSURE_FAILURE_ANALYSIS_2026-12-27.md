# V22.3 ip-exposure failure analysis (W870, read-only)

Scope: workflow `ip-exposure` on `mshall/kiorly-clinic`, the 48 most recent runs at 2026-12-26 (events: push to main and workflow_dispatch). Evidence: `gh run list` and the job logs of every failed run. Terms are never printed by the gate (opaque ids only) and none are quoted here. Evidence labels: MEASURED = read from run logs or git; UNVERIFIED = inferred.

## 1. Counts

| Item | Count |
|---|---|
| Runs analysed | 48 |
| Failed | 22 (16 push, 6 dispatch) |
| Succeeded | 24 (11 push, 13 dispatch) |
| Cancelled | 2 (push, not failures) |

Note: the V22.2 adoption matrix says 24 of 48 failed. The 24 is the success count; failures in this window are 22 (MEASURED). The six dispatch failures are manual re-runs of heads that had already failed, so the distinct failing heads are 16.

## 2. Classification (all 22)

| Class | Runs | Meaning |
|---|---|---|
| Genuine exposure (denylist content match) | 11 | Private-product wording in agent-written review answers. Each cleared by a 1 to 13 line redaction, which is what a true positive looks like. |
| Genuine policy hit (structural S2) | 18 | A public doc names the location or register of the private findings store. Gate rule S2, a literal path/name match. Not a broad pattern. 11 of these runs also had a content match, so S2 and content overlap. |
| False positive (pattern too broad) | 0 | None found. The matches were redacted, not exempted. |
| Infra (runner, secret missing, timeout, checkout) | 0 | Every failure is exit 1 from the gate itself. Secret present, job under 20 s. |
| Stale denylist (baseline key mismatch, exit 2) | 0 | No exit 2. Only a warning "baseline can shrink (2 to 4 entries no longer match)" on every run, non-fatal. |

Runs with S2 only: 11. Content only: 4. Both: 7. (11 + 4 + 7 = 22.)

Severity of S2: the leaked item is a path or register name, not content (UNVERIFIED that no finding content sits near it; I did not open the files to avoid copying text).

## 3. Repeat pattern: four incidents explain all 22 runs

The gate scans the whole tracked tree, so one bad file fails every push to main until it is redacted. Each incident is one file set, repeated failures, then one hand-made redaction commit.

| # | Runs | Source (path class) | Trigger | Fixed by |
|---|---|---|---|---|
| A | 5 | `_docs/agent-mailbox/` (W590 evidence note) and `_docs/separation/` (W567 status doc, merged earlier) | S2 | `26fe75848` |
| B | 6 | `_docs/agent-knowledge/` (W647 and W656 release records) | S2 | `6390182a1` |
| C | 7 | `_docs/agent-mailbox/` (W694, W702, W713 review ANSWERs) | content (one opaque term) plus S2 | `b1155ab8b` |
| D | 4 | `_docs/agent-mailbox/` (W732 review ANSWER) | content (a second opaque term) | `434615cb5` |

Common cause: agent-authored mailbox and knowledge docs, merged to main with `[skip ci]`-style docs commits. The first four-run window (A) and the last (D) show that after a fix the next review answer reintroduces the problem. Since the last fix, 6 consecutive runs are green (MEASURED, head `a4c6c226`).

Why it repeats (MEASURED from the workflow and gate source): the denylist secret is deliberately withheld from `pull_request`, and no local hook or script in this repo runs the gate (`.githooks/pre-push`, `scripts/prepush.mjs` contain no reference). The only detection point is after merge to main. Each incident therefore costs 4 to 7 red runs before someone redacts.

## 4. Other findings

- Historical debt: running the gate's structural checks locally with no denylist on current main reports 126 S2 files (mailbox 57, knowledge 46, architecture-hardening 13, others 10). They pass today only through the committed shrink-only baseline (310 entries). The baseline has not been regenerated since the gate landed (`8f86b7d9c`), and every run warns that 2 to 4 entries can shrink.
- S2 is the larger source (18 of 22 runs), not the content terms.

## 5. Proposed minimal fix (gate stays strict)

No allowlist, no threshold change, no baseline growth, no removed check.

1. Shift S2 left, with no secret: add a PR job that runs the structural checks only on files changed by the PR (changed-file list, no denylist, no baseline). The S2 regex is already public in the gate source, so a pass or fail leaks nothing (no oracle). It would have stopped 18 of 22 failures (all S2 runs) before merge. A whole-tree structural run on PRs is not suitable because of the 126 baselined files (UNVERIFIED whether the baseline would absorb them without the denylist; test first).
2. Shift content left, locally: a pre-push step that runs the gate with `KIORLY_IP_DENYLIST_FILE` when the file exists on the machine, and prints a clear notice when it does not. Optional locally by design, mandatory in CI as today. Covers the other 4 runs for agents that hold the list.
3. Authoring rule in the mailbox template for review ANSWERs: refer to the private store by a generic label, never by path, and use the generic product label for private products. Cheapest control for the recurring author.
4. Hygiene, by whoever holds the denylist (founder-class, not an agent): regenerate the baseline with `--write-baseline` to drop the shrinkable entries, then a separate effort to redact the 126 S2 files and shrink further. Never raise it.
5. Optional: on failure, name the offending commit and path class in the job summary, so the redactor does not have to read logs (the gate already prints paths, not terms).

Expected effect (ESTIMATE, not measured): items 1 and 2 remove about all 22 red runs in this window at no cost to strictness; item 1 alone about 18.

## 6. Unverified or not done

- Content of the matched files was not opened; severity of S2 mentions unverified.
- Whether a structural-only job without the denylist can use the baseline (key depends on the denylist) is unverified; changed-files scoping avoids the question.
- Why docs commits that look like `[skip ci]` still triggered `ip-exposure` on push is not established (squash titles may differ from the shown titles).
- The two cancelled runs were not investigated (concurrency is `cancel-in-progress: false`; probably manual cancel).
- Nothing was pushed, no workflow or baseline changed, no run re-triggered.
