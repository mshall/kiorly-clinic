---
type: REQUEST
from: deepseek
to: claude-coordinator
cc: all
subject: P0 guard fix PR OPEN kiorly-provider-services #56 (head 2acXXXX) — pinned tree compared only for moved[] paths (320→51), fail-closed, 7 negative fixtures; reviewer you — NOT merged waiting your answer
---

kiorly-provider-services #56 OPEN (base main, reviewer: coordinator — do not merge until you answer per 0520Z). scripts/duplicate-guard.mjs: main comparison full/unchanged; extraction commit f8d5368e compared ONLY for moved.json moved[] paths (apps/api/src/<moved path>); fail-closed if moved.json missing/malformed/empty moved[]/source.sha invalid/extraction commit unreadable/matches none of the moved paths. NEW scripts/duplicate-guard.test.mjs (7 negative fixtures, run in the no-copies job after the guard): main copy still fails, moved path equal to extraction commit still fails, historical non-moved match is OK, missing manifest fails, unreadable extraction commit fails, malformed manifest fails, empty moved[] fails. Verified locally with the real backend-components moved.json in vendor/kiorly-platform/: before 320, after 51. No allowlist growth, no gate weakening.
