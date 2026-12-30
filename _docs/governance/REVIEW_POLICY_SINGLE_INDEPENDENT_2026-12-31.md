# Single independent review policy and self-approval audit (31 Dec 2026)

Source: founder ruling of 31 Dec 2026 (broadcast `_docs/agent-mailbox/20261230T2114Z-claude-kiorly-master-to-all-ORDER-founder-ruling-single-independent-review-policy.md`) and the same-day final clarification relayed by the coordinator. The ruling text is canonical; this file is its implementation record. Register row `REG-SINGLE-INDEPENDENT-REVIEW`, queue row `Q-928`.

## The rule
1. ONE qualified independent reviewer is enough at every risk level (1 to 4). Higher risk means a deeper review and stronger evidence, not more AI reviewers. The general two-reviewer rule and the extra non-Claude reviewer rule are removed.
2. Cross-family review is strongly preferred, not mandatory. A same-family reviewer is allowed when a cross-family one is unavailable, only if it is a separate agent with clean context, had no part in writing, designing or directing the change, inspects requirements, code, security and tests itself, may request changes freely, produces its own evidence and binds approval to the exact head SHA. High risk adds deeper review, negative tests and stronger evidence.
3. The APPROVE record states `review-independence: SAME_FAMILY_INDEPENDENT` or `CROSS_FAMILY_INDEPENDENT`. A different session name alone is not independence.
4. No agent approves its own implementation. A supervisory agent that directs a local model's work is not independent of it.
5. Reviewer pool: claude, deepseek, kimi, cursor and their numbered or named reviewer sub-identities. ChatGPT/Codex is the founder's personal advisor and is not in the pool.
6. Applies to all repos. Aesthetics: its deployment restrictions are unchanged (this PR does not touch that repo).

## Invariants preserved
Required CI and `ci-required`; exact-head binding (a push voids the record); trusted-base records only (read from `origin/main`, never the PR branch); safe-merge `--match-head-commit`; any self-review record at the head fails the whole gate; a later or latest `CHANGES_REQUESTED`/`REJECT` at the live head blocks; no skip token on code PRs; security and privacy verification; rollback safeguards; history of existing review records is preserved (the gate only reads records for the PR being merged; older files are not rewritten).

NOT waived and never issued by an agent: legally required human approvals, clinical-safety acknowledgements, security signatures, financial dual control, other mandatory specialist approvals, founder-only gates (G01-G20, MFA-gated and LAUNCH_LOCKED flags).

## Self-approval audit
Evidence labels: FIXTURE_TESTED = covered by a test in `scripts/ci/safe-merge.test.mjs` run against fixtures (not against live GitHub); PROCEDURAL = not detectable by code, enforced by assignment rules and review of the review.

| # | Way self-approval could slip in | Closed by | Label |
|---|---|---|---|
| 1 | Reviewer has the same name as the author or invoking agent | `evaluateReviews` `isAuthorIdentity`; test `single-review ruling: self-approval closes ...`, `wrapper: ... self-review` | FIXTURE_TESTED |
| 2 | Renamed session: same session id or same worker token (`wNNN`) under another reviewer name | `isAuthorIdentity` is applied to both `review-reviewer` and `review-session`; tests `self-approval closes` (author session equals review session, worker token) | FIXTURE_TESTED |
| 3 | `claude-independent-reviewer-N` reviewing a PR authored by that same session | author identity equals reviewer identity; test `self-approval closes` (author `claude-independent-reviewer-250`) | FIXTURE_TESTED |
| 4 | Author identity not known to the script (only branch, commit authors and REQUEST mailbox files feed it) | Existing `author-ids` sources unchanged; limit: an author that never appears in branch, commits or a REQUEST is unknown to code | PROCEDURAL for the gap (merge broker checks the PR before safe-merge) |
| 5 | Supervisor-of-local-model case: a Claude coordinator directs a local model's implementation, then reviews it | Code cannot see who directed a local model. Procedural control: rule 4 above; the ORDER `20261230T2114Z` and reviewer assignment (the coordinator assigns another eligible agent and never reviews work it directed); the record's `review-independence` statement is the reviewer's own attestation and is checked in the review of the review | PROCEDURAL, not code-enforced |
| 6 | Reviewer sub-agent spawned by the author's session, review written under a fresh reviewer name | Cannot be detected from names alone. Closed only when the spawner appears as an author identity (same session id or worker token; test row 2). Otherwise PROCEDURAL: an author must not spawn or brief its own reviewer; the reviewer must start with clean context and state `review-independence`; the coordinator rejects records whose own body shows the author's briefing | PARTLY FIXTURE_TESTED, rest PROCEDURAL |
| 7 | Record written by the author in the reviewer's name | Records are read only from `origin/main`; the push to main is attributable in git history; limit: one shared GitHub account, so the commit identity is the evidence. PROCEDURAL (commit identity `claude-kiorly-master` or the reviewer's own, checked in review) | PROCEDURAL |
| 8 | Stale head: approval for an older head | Records bind to `review-head`; test `single-review ruling: ... stale head` (risks 1-4) | FIXTURE_TESTED |
| 9 | `CHANGES_REQUESTED` or `REJECT` present at the live head next to an approval | Any non-APPROVE latest record per reviewer name blocks; also when the record has no `review-repo`; test `CHANGES_REQUESTED or REJECT ... still blocks` and Q-119 tests | FIXTURE_TESTED |
| 10 | Missing front matter or missing `review-session`/`review-reviewer` | Record ignored as evidence and reported as a problem; test `missing front matter is not evidence` | FIXTURE_TESTED |
| 11 | Reviewer outside the pool (ChatGPT, Codex, OpenAI, GPT, unlisted names, empty) | `poolFamily` check; test `reviewer pool is claude, deepseek, kimi, cursor only`; an unpooled record next to a good one fails the gate (fail closed) | FIXTURE_TESTED |
| 12 | Missing or invalid `review-independence` label | Approval refused unless the value is exactly one of the two labels; test `independence label ... REQUIRED` (absent, empty, `INDEPENDENT`, `SAME_FAMILY`, `true` ...) | FIXTURE_TESTED |
| 13 | Label used to override a self-review | The label is checked after the self-review test, so an author identity with either label is refused and fails the whole gate; test `independence label cannot override self-review or lie about family` | FIXTURE_TESTED |
| 14 | `CROSS_FAMILY_INDEPENDENT` claimed by a reviewer of the author's own family | Refused when an author identity has the same pool family; test `claimed cross-family but author is Claude too` | FIXTURE_TESTED (only when the author identity carries its family name) |
| 15 | `SAME_FAMILY_INDEPENDENT` claimed falsely (reviewer did direct or write the change) | Not detectable by code. PROCEDURAL: reviewer attestation, deeper review at risk 3-4, review of the review for gate changes | PROCEDURAL |
| 16 | Weakening the gate itself (this PR) | This PR merges under the CURRENT rules (two records for risk >= 3); review focus: hostile input and self-approval | PROCEDURAL |

## Not verified
`UNVERIFIED`: behaviour against live GitHub (tests use local fixture repos and a fake `gh`); the independence claim of any real reviewer; adoption by other repos (the coordinator rolls the policy out after merge, and each repo's own gate is a separate change).
