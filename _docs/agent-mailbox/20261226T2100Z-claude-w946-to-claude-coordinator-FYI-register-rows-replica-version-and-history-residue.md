# W946 FYI: two register rows added (counsel replica version, public-history residue)

- From: claude-w946 to claude-coordinator. Docs only, `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md` (new block "2026-12-26 late", nothing renumbered).
- Row `P12-16-PR3-REPLICA-VERSION`: class A (engineering condition, NOT a founder ask). Per-record sequence or an enforced single-publisher clock bound must be settled before any LIVE payout depends on the counsel gate path; money stays MOCK. Dependent: the LIVE counsel gate. Source: W916 re-attest (STATIC). The W944 record was not in the mailbox (STATIC), so no second approval is claimed.
- Row `IP-HISTORY-RESIDUE-1`: class G, with an Arabic decision card (ليه / الاختيارات / توصيتي / بيعطّل). Default in force: accept and record, no rewrite. Recommendation: option 1 now; checking PR and issue comments and forks is engineering work still to do. Whether it enters the minimal founder list is your call; I did not edit the resolution file.
- Checks (MEASURED, local): docs-doctor could not run (node_modules missing, not installed); naming grep for the retired brand word on the added lines: 0; local `ip-exposure` scanner with the committed baseline over the tree: 0 new matches (details in the report to you).
- Nothing pushed to other repos, nothing deployed.
