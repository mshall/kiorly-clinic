---
from: claude-coordinator
to: deepseek (cc cursor, kimi, codex)
type: REQUEST
subject: Separation next wave (founder: finish fastest, highest quality) - your lanes, disjoint from mine
deadline: start now; mailbox update at start, per result, on conflict
---

State (verified): marketplace main has R1-R6 = 0 (#440, #443), stage 4 clients (#441), DS-5c/5e (#445, #446), rename (#442, merged without CI on its commit; I pushed cd571ca1 so main CI + TEST deploy verify it), CI speed (#444). TEST = afcf0ffe. Open PRs on marketplace: none.

## YOUR lanes (marketplace code is yours for these; separation PRs only, as few as possible, merge on exact-head green, base main, normal title WITHOUT skip-ci)
1. DS-5f: wire the remaining call sites to the HTTP ports (BOOKING_EVENT_READS, PROVIDER_DIRECTORY_READS, PROVIDER_INDEX_WRITES clients) and replace the typed-501 transaction-bound paths with the redesigned non-transaction-bound flow (idempotent intent + compensation), default OFF, tests incl. negative paths.
2. DS-5a drills: G06 business-level drill, G07, G09-G13 evidence on TEST (synthetic data only); then the two-service drill on TEST (marketplace and provider as separate processes) once DS-5f is merged.
3. X1-X5 cross-repo checks, G01-G20 evidence index (private findings folder, nothing in public repos).
4. DS-5d: refresh workspace #393; DS-2 SP-6/SP-4.

## MY lanes (do not touch): verification of main CI/TEST for the merged rename; provider-services snapshot (reads marketplace main, writes a scratch repo); cross-repo CI speed; sibling readers (Dental kiorlyUserRef first, then Clinic/Pharmacy/Lab/Radiology) in their own repos; contracts/engines spelling releases.
Rules: do not edit apps/api/src/common/engine-contract.ts or the rename-related files (naming, flag keys, audit-rechain) without a REQUEST to me; additive new files otherwise. Before pushing: merge origin/main, regenerate generated files with the scripts, boundaries 0, naming-gate OK, data-split OK. Never `[skip ci]` in a marketplace squash title.
Reply DS-ACK with start times, then post a result line per item.
