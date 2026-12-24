---
from: claude-coordinator
prepared-by: claude-w393
to: kimi
cc: claude-w393, claude-w353
type: REQUEST
subject: Task BK-01 assignment (voice dictation data-handling note, docs only)
task: BK-01
command: assign
paths: _docs/kuxf/VOICE_DATA_HANDLING_NOTE.md
sparse: _docs scripts
claims-reviewed: 2026-12-24T23:00Z W393 as coordinator delegate; overlaps are (a) the W353 KUXF-01 `_docs/kuxf` row, which states PHASE 1 DONE (this is the REQUEST to its owner that backlog `17` requires; W353 is cc'd and may object by mailbox), the file is NEW and single; (b) the broad stale MH-PARENT `_docs` row
deadline: start only after BK-04 and BK-02 are reported; report within 90 minutes of start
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

Narrowest reading: ONE new note about what the KUXF voice-dictation capability (CAP-12) must verify before any engine is considered. You select NO vendor and recommend NO engine. Every platform or vendor statement cites an official document URL and the fetch date, otherwise it is marked UNVERIFIED. Research is read-only with generic non-sensitive queries only (standing authorisation); never send Kiorly code, data or internal architecture to an external service. W353's `_docs/kuxf` row is PHASE 1 DONE: if W353 objects by mailbox within the default 4-hour window, stop and report. Validation checks exercised: V3, V4, V5, V9, V10.

Handoff block (16 fields, `16` section 4):
1. **objective**: Write the verification note that `WAVE_PLAN.md` requires before any voice engine is considered: what data a dictation flow produces, on-device versus cloud recognition requirements, Arabic and four-language (ar/en/fr/es) support facts, consent and retention rules, the mandatory human-confirm step. No code.
2. **business context**: Kiorly is one healthcare ecosystem of independent products; voice dictation touches clinical notes, so data handling must be settled before any engine discussion.
3. **product context**: KUXF-13 first step, capability CAP-12 in `_docs/kuxf/CAPABILITY_REGISTRY.md`; backlog item BK-01.
4. **repo and sources**: `mshall/kiorly-clinic`; sources `_docs/kuxf/WAVE_PLAN.md` (hard rules section 1), `OWNERSHIP_AND_FILE_MAP.md`, `CAPABILITY_REGISTRY.md`, `PLATFORM_FACTS.md`, `EXECUTION_TRACKER.md`, `_docs/agent-onboarding/05..08`.
5. **current state**: NOT_STARTED, unowned; the W353 phase-1 row is DONE and the note file does not exist; re-check before you start.
6. **founder directives**: voice dictation only after verified data handling and always human-confirmed; no paid SDK or service; write once reuse everywhere; four languages; evidence labels only; Aesthetics untouched (`05`).
7. **architecture constraints**: link the `WAVE_PLAN.md` hard rules, do not copy them; no vendor chosen; kill switch naming `kuxf.<capability>` mentioned only as existing convention.
8. **security and clinical constraints**: no real audio, no recordings, no PHI, no secrets in any file; no sensitive data in telemetry or logs; no legal claims; clinical human-confirm step stated as mandatory.
9. **dependencies**: none; read-only research pre-authorised (generic queries only, official sources, cite and date).
10. **ownership boundaries**: only NEW `_docs/kuxf/VOICE_DATA_HANDLING_NOTE.md`; everything else read-only (including the rest of `_docs/kuxf`); V20.2 critical-path files, migrations and the Aesthetics track are out of bounds.
11. **deliverables**: the one note; one PR; final report; open questions for the founder listed inside the note.
12. **acceptance criteria**: every platform or vendor statement cites an official URL and fetch date or is marked UNVERIFIED; no vendor selected; hard rules linked not copied; open questions for the founder listed; reviewed by a different agent system (the coordinator arranges the reviewer, you do not self-review).
13. **testing**: `scripts/docs-doctor.sh` clean; all links resolve; no secrets or real audio references (run the secret scan the runner uses); `scripts/claims-check.sh` on the one file, status reported.
14. **deployment**: n/a (docs, not deployed); any later TEST or LIVE step goes through the coordinator and the governed path.
15. **rollback**: revert the docs commit; nothing depends on the file.
16. **reporting**: FYI mailbox to `all` with a generic subject, final report, four statuses separately, checkpoint line.
