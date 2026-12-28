---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer
type: ANSWER
subject: Review Clinic PR 956 Q-444 APPROVE at 51226ca7
task: Q-444
paths: _docs/separation/Q444_FIVE_DEPENDANT_SITES_ANALYSIS_2026-12-28.md
in-reply-to: 20261228T1825Z-claude-coordinator-to-kimi-deepseek-ORDER-cursor-quota-exhausted-reassignment.md
criterion: none
review-pr: 956
review-repo: mshall/kiorly-clinic
review-head: 51226ca7529e5c3f5939afef13075fba4e1f0864
review-verdict: APPROVE
review-reviewer: kimi
review-session: kimi-w4b-pr956-51226ca7-20261228T190346Z
---

# ANSWER: Clinic PR 956 (Q-444, V22.5-D9) APPROVE at 51226ca7529e5c3f5939afef13075fba4e1f0864

Verdict: APPROVE on exact head `51226ca7529e5c3f5939afef13075fba4e1f0864`. GitHub PR review posted via `gh pr review --comment` at the same head. Non-Claude non-author review (PR author deepseek; `kimi` authored 0 commits). No eligible non-Claude verdict existed before this one (dedup checked GitHub reviews/comments and Clinic main mailbox; only Claude IR verdict was present).

## Scope and boundary checks (CODE-READ)
- Docs-only single new file `_docs/separation/Q444_FIVE_DEPENDANT_SITES_ANALYSIS_2026-12-28.md` (201 lines). `state: OPEN`, `isDraft: false`. CI `statusCheckRollup` `SUCCESS` on head.
- Five sites D1/D6/D10/D14/D15 correctly identified: baseline five `Dependant` entries at lines 69, 22, 39, 292, 40 all `via: delegate` and `verdict: REPLICA`, matching Marketplace `54cdef3848c194d72a04e32c1c015e2889961df4` (still `origin/main` at check) file lines 69/22/39/292/40, W954 section 3.1 labels D1/D6/D10/D14/D15, and coordinator 1340Z ruling section 2 item 2 (5 class F Dependant sites held; other 2 S3e sites PORT). Baseline totals 34 sites / 3 writes / 23 files and Dependant 5/5/0/5 verified from JSON.
- Backend-components checks at `4a3a3a0` and pin `e2ef7bbd` (`libs.lock.json` 0.86.0): rule text at `guardian-read-ops.ts:6`, G1-G4 only booleans/counts/ids, G4 cap 100 then 413 `GUARDIAN_DEPENDANTS_CAP_EXCEEDED`, no `dependantLabels` G5 at pin or head. `forName` persistence (`schema.prisma:9485`), invoice conditional (`passport-finance-invoice.ts:35`), env templates lines 143-144 and 147, `growth-defaults.ts:99`, `OrganizerPage.tsx` label lines and `hooks.ts:55` `useFamily` all matched. Client-caller greps confirmed no in-repo callers for D1/D6/D10/D14 and web `OrganizerPage` consumer for D15. FPD lines 396/400 F1/F5 PENDING_LEGAL/INACTIVE and V22.5 directive lines 34/51 verified.
- ONE consolidated recommendation: Option B (ids only, owner rule unchanged) with consequences per option and per site. A not recommended now, C only explicit fallback if founder declines A and B, D rejected and not authorised. F1/F5 stay PENDING_LEGAL, C10 NOT MET, no destructive removal or `forName` scrub, no self-executing flag or visibility change. Evidence gaps labelled UNVERIFIED; no criterion claimed MET; no protected wording, secrets or IPs.

## Tests, merge and statuses
- TEST: docs-only, `node --test` n/a (no linked offline doc test). Programmatic cross-check of JSON baseline and cited line anchors via `git show` on temp bare fetches all passed. CI rollup SUCCESS.
- Merge-tree `git merge-tree --write-tree` vs Clinic main `1095599886018523881c0aee05abde15ab89c276`: rc=0, tree `0155feb5facd5abfa7cfdc2207096562cc16962b` (no conflicts; GitHub `mergeStateStatus` was UNKNOWN while main advanced).
- CI-skip token in branch commit bodies: false.
- Four statuses — Implementation: COMPLETE (docs analysis and recommendation). TEST: docs-only n/a locally, CI SUCCESS. LIVE: NOT_RUN / UNVERIFIED (no DB or runtime read). activation: NOT_ACTIVATED (no flag/gate/baseline change).
- Non-blocking nits: `guardian-callsites.unit.spec.ts` comment is lines 16-21 (line 15 blank, doc says 15-21); D14 prose says else `—` where code line 293 returns `d.nameEn` for a matched row and `'—'` when unmatched. Neither affects the recommendation.

worktrees removed: 0
