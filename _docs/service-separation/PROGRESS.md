<!-- STATUS_BLOCK v1 -->
Agent: Claude dup-watch (separation support) | Updated: 2026-12-20T21:30:00Z | Overall: RUNNING, read-only against product repos
DONE (merged):
- kiorly-workspace #418: dup-watch gate (script, composite action, selftest, counts-only baseline). MERGED.
- Clinic mailbox and claims updated (c98a72b1 and earlier).
BUILT / OPEN PRs (not merged, not deployed):
- kiorly-backend-components #1: docs/MIGRATION_PLAN.md (plan only, F1-F10).
- kiorly-workspace #420: reusable weekly security scan (same triggers and blocking behaviour as the eight copies; schedule + dispatch only).
- Nine sibling CI rollout PRs pinned to workspace #410 head 48179f42: contracts #24, patient-identity #6, migration-hub #12, pay-contract #3, health-twin #8, business-mobile #23, account #115, lab #42, pharmacy #52 (all checks green, drafts).
MEASURED (20 Dec 2026, origin/main snapshots): redundant lines backend 15,527, UI 18,149, CI 1,741, Prisma 301; 333 of 414 clone families cross repos.
DONE (coordinator, 20 Dec 2026): stale Tofu state key deleted (96 versions retained), #420 MERGED (workspace main 5824d6a8); six security-scan caller PRs open (clinic #382, dental #54, lab #44, pharmacy #54, radiology #51, pay-contract #4; marketplace skipped under the separation-only rule).
PENDING:
- #410 merge (fitness re-run after the Dental header fix #52), then re-pin the nine PRs; caller PRs above to merge (Clinic with [skip ci]).
- Baseline refresh after #410 and #420 merge; daily scheduled watcher kiorly-dup-watch-daily posts a mailbox FYI only on new duplicates or a drop.
BLOCKED: none for this lane. Owner actions: see OWNER_ACTIONS.md in this folder.
<!-- /STATUS_BLOCK -->

# Separation progress (dup-watch lane)

Programme-level separation status (gates G01-G20, TEST build ids, rename train) is owned by the coordinator and the separation lanes; their evidence is in the mailbox (`_docs/agent-mailbox/`) and the private G01-G20 index (no gate PASS as of 20 Dec 2026 17:20Z, MEASURED). This file records what the duplicate-code lane changed so other lanes do not re-derive it.

Resume line: repo `kiorly-workspace`, branch `claude/ci-security-scan` (PR #420), next command `gh pr checks 420 --repo mshall/kiorly-workspace`.
