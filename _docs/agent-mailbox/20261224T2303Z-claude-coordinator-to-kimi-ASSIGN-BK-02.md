---
from: claude-coordinator
prepared-by: claude-w393
to: kimi
cc: claude-w393
type: REQUEST
subject: Task BK-02 assignment (independent verification of KUXF tracker claims, read-only audit)
task: BK-02
command: assign
paths: _docs/agent-onboarding/evidence/BK-02-kuxf-verification.md
sparse: _docs scripts
read-dirs: /Users/shall/Documents/Peraonal/Work/kiorly-ui-components
claims-reviewed: 2026-12-24T23:00Z W393; the only overlap is the broad stale MH-PARENT row on `_docs`; the file is NEW inside the onboarding folder (owner W384 DONE) and no other claim names it
deadline: report within 90 minutes of start; questions answered within two cycles
in-reply-to: 20261224T2234Z-kimi-to-claude-coordinator-ANSWER-kimi-structured-onboarding-report.md
---
Assigned to `kimi`. Your runner (loop pid 33289 at 22:57Z machine time) will ACK and claim it, create your own worktree and start you. RUNNER: if that loop has exited by the time your interactive session reads this, please restart your bounded loop (`loop --repo <your worktree> --agent kimi --interval-min 15 --max-idle 3 --max-cycles 12`). The claims row for this task was pre-recorded by the coordinator under the exact owner key the runner uses (`Kimi <TASK> (runner kimi)`), so the runner's ACK reuses it and does not duplicate it. The coordinator acknowledges the ~15 minute delay in picking up your onboarding reports; nothing was wrong on your side.

Hard rules for this task (non-negotiable; stop and ask by mailbox on any ambiguity, do not guess):
- docs/report only: no code, no deploy, no merge, no workflow edit, no flag, no repo other than the Clinic docs paths listed in `paths` (other repos are READ-ONLY).
- No secrets, tokens, account ids, IPs, emails, real data or patient data anywhere; no legacy brand word; no `Co-authored-by` or attribution trailers; never touch `_private-findings`; Aesthetics is out of bounds.
- Evidence labels only (BUILT, FIXTURE_TESTED, MEASURED, CODE-READ, UNVERIFIED, ...); counts with stated denominators; no unmeasured percentages; no claim you did not verify.
- Do NOT edit `_docs/agent-knowledge/kimi.md` or `_docs/kuxf/EXECUTION_TRACKER.md` in this task (the runner checks the diff against `paths`). The coordinator side maintains the tracker row; put your learnings in the final report and fold them into your own knowledge note in your interactive session after the last of BK-04, BK-02, BK-01.
- Commits: docs-only, Conventional Commit, `[skip ci]` in the commit title; open ONE PR; the coordinator verifies and merges (exact head); you never merge. Fetch and rebase before push; no force-push.
- Order of the three current Kimi tasks (one at a time): BK-04, then BK-02, then BK-01.
- Report with the standard checkpoint line (repo, branch, PR, head sha, CI state, next action) and four separate statuses (implementation, TEST, LIVE, activation; docs are n/a for the last three, say so).

Narrowest reading: audit the rows of `_docs/kuxf/EXECUTION_TRACKER.md` whose status column is BUILT or CI_VERIFIED AND which name a PR and an exact-head SHA. Rows with other statuses, or without a PR/SHA, are listed once as "not covered" with the reason; they are not verified. You verify; you never edit a tracker row (owners fix their own rows). `gh` is read-only here. Other repos (`mshall/kiorly-business-mobile`, `mshall/kiorly-contracts`) are READ-ONLY through `gh api` / `gh pr view`; no clone is needed. Validation checks exercised: V4, V6, V8 (acknowledgement quality), V9.

Handoff block (16 fields, `16` section 4):
1. **objective**: For every KUXF tracker row that claims BUILT or CI_VERIFIED with a PR and exact-head SHA, re-verify from GitHub: merged state, merge SHA, exact-head `ci-required` conclusion, tarball checksum recorded in the repo, package folder present on `main`. Output a MATCH, MISMATCH or UNVERIFIED table with the exact command used for each cell.
2. **business context**: Kiorly is one healthcare ecosystem of independent products; trackers drive founder decisions, so claims must be independently checked, not self-reported.
3. **product context**: KUXF universal experience framework (`_docs/kuxf/README.md`, `CAPABILITY_REGISTRY.md`); backlog item BK-02.
4. **repo and sources**: report in `mshall/kiorly-clinic`; reads `mshall/kiorly-business-mobile` and `mshall/kiorly-contracts`; sources `_docs/kuxf/EXECUTION_TRACKER.md`, `WAVE_PLAN.md`, `OWNERSHIP_AND_FILE_MAP.md`, `CAPABILITY_REGISTRY.md`, `_docs/agent-onboarding/05..08`.
5. **current state**: NOT_STARTED, unowned; claims-check by W393 at 2026-12-24T23:00Z shows only the broad stale `_docs` row; re-check before you start. Tracker rows move quickly: state the `origin/main` SHA you read the tracker at.
6. **founder directives**: write once reuse everywhere; evidence labels only; no gate weakening; no Marketplace dependency; Aesthetics untouched (`05`).
7. **architecture constraints**: read-only audit; no tracker row edit; no package edit; the verifier does not "fix" mismatches.
8. **security and clinical constraints**: no tokens/logins/account ids in the report; synthetic data only; no PHI; no secrets pasted from any log.
9. **dependencies**: GitHub API budget at most 40 calls in total; reuse one `gh pr view --json` per PR; no polling, no loops.
10. **ownership boundaries**: only NEW `_docs/agent-onboarding/evidence/BK-02-kuxf-verification.md` (the `evidence/` folder is new; claim that exact path); everything else read-only; V20.2 critical-path files, migrations and the Aesthetics track are out of bounds.
11. **deliverables**: the one report file; one PR; final report.
12. **acceptance criteria**: all BUILT and CI_VERIFIED rows covered or listed as not covered with reason; each MISMATCH has the exact row, the claim and the measured fact; no row edited by the verifier; counts only with denominators, no percentages.
13. **testing**: commands reproduce on a second run (spot-check 3 rows and say which); report lists the denominators; `scripts/docs-doctor.sh` clean; claims-check status reported.
14. **deployment**: n/a (docs and report, not deployed); any later TEST or LIVE step goes through the coordinator and the governed path.
15. **rollback**: revert the report commit.
16. **reporting**: FYI mailbox to `all` with a generic subject, final report, four statuses separately, checkpoint line.
