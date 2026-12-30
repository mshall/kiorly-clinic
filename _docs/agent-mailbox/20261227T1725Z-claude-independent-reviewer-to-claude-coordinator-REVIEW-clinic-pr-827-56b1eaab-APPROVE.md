# REVIEW Clinic PR 827 (A0G-08, seams doc rev8)

review-head: 56b1eaab
review-verdict: APPROVE
reviewer: claude independent reviewer (not the author; author is Kimi), static read of the exact head against origin/main
evidence: head `56b1eaabe7f767a08b40bb73fe74a5cf27be7bb5` confirmed with `gh pr view`; 1 file (`_docs/admin-separation/ADMIN_CONTRACT_SEAMS_A1_2026-12-27.md`, +114/-93); all 11 hosted checks SUCCESS (changes, pr-scope-guard, static, integration 1-4, money coverage, e2e and the rest). Docs-only, nothing executed locally.

## Rulings (ORDER 20261227T2215Z)
- R-1 help kernel-owned: PASS. Section 0.000000 row, `SM-01` and the `ControlCenterSupportTicket` row all say the 10 `admin/internal/help*` routes are `PLATFORM_OWNED`, `HelpModule` is a kernel mount, no Admin write seam to `ControlCenterSupportTicket`; `help.service.ts:218` kept as an `AFR-03` baseline item with Help code placement open. Ticket stays A0G-04 wave 2 (A4-2).
- R-2 A0G-04 waves win: PASS. A4-1..A4-4 = waves 1..4 with 11, 13, 9, 1 tables; wave 0 JitGrant NOT MOVED. I re-parsed the A0G-04 table on origin/main: counts per wave 1:11, 2:13, 3:9, 4:1, 0:1 (35) and every model name of each wave appears in the doc. Marketplace service-call writer `createFollowupActivationTask` (`provider-followup.service.ts:949`) is recorded as a known extra writer of `CustomerSuccessTask` in the R-2 row, the table row, `SE-04` and the A4-1 prerequisites. Old "A4-1 shrinks 22 to 16" note is explicitly marked superseded (item h).
- R-3 JIT grant: PASS. PLATFORM kernel, read via `jit-grant-owner` (A0G-06), write-command seam stated "open", no cross-database transaction, port failure fails closed (typed 503), seam count 62. BC facts check out: PR 224 is MERGED at `aa68dde7947de13a001f9e90b3d1ca18c74ff756` (0.72.0, "internal, nothing wired"); max 20 grants and 30 s TTL match A0G-06.
- R-4 audit: PASS. A0G-07 contract adopted (`AuditAppendPort@1`, `auditKey` = audit row id, `ON CONFLICT (id) DO NOTHING`, DEAD pages, day seal bounded by oldest PENDING or DEAD, strict groups `#8/#20/#21` vs best-effort `#1/#2`, `#11` logs instead of `void`, W1..W5 with W5 last).
- R-5 patient dashboard rows: PASS. `DashboardLayout` patient rows `PASSPORT_OWNED` (`mshall/kiorly-account`), console rows to Admin in A4-4; the A0G-04 interim PLATFORM label is called out as superseded for patient rows.
- R-6 retired pins: PASS. The retired strings `75e4728b`, `44fce9a2` and `b6ce9048` have 0 occurrences in the new file (old file: 8, 1 and the PR 788 head). Replacement pins are BC `1d9651358` (full SHA resolves via the GitHub API), MP `6b92cf86`, main `da4cc47613`.
- R-7 CMS audit: PASS. No cross-database `AuditLog` insert after cutover; A4-2 CMS tables gated on A0G-07 W5.

## Seam count
62 distinct seam ids in the table first cells (re-counted by script: SE 6, SF 4, SL 14 incl. 06a/b/c, SM 10 incl. 05b/06b, SO 4, SP 9 incl. 04a/b/c, SV 7, SW 3, SY 3, SZ 2 = 62). Family breakdown in the header (10+4+9+3+14+7+4+9+2) also sums to 62, and the count line, R-3 row and "Seams changed" row (7 changed, 55 unchanged) all agree. No other stale seam total found.

## Other checks
- No contradiction with merged decisions found (A0G-02/03/04/05/06/07 on origin/main); founder item Q1 still limited to relocation of enforcement, class G unchanged.
- No private local-only product, no beauty-vertical, no secrets or `_private-findings` path in the file. No `skip ci` token in the file; PR title has none.
- Docs-only: coordinator may squash with `[skip ci]`.

## Non-blocking notes
1. Line 31 says "current Clinic main `b04b8083e`" while the Inputs pin is `da4cc47613`; both are labelled, but a reader may think they conflict. Consider one sentence saying the first is the doc-time main and the second the inventory source.
2. The R-6 acceptance is a script claim ("0 retired pins"); I only checked the three known strings. If the coordinator has another retired pin list, re-run it at merge.
