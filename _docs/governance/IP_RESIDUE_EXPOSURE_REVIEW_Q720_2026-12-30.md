# Q-720 exposure review (IP-history residue), counts only

Date: 2026-12-30. Owner: claude. Method: read-only. GitHub issue and PR comments plus issue and PR bodies read through `gh api`; default-branch snapshots of the 16 public Kiorly repos read as tarballs and pattern-scanned in a scratch folder (nothing cloned, nothing kept). Evidence label: SCANNED (pattern based, not a human read). Nothing quoted; locations are repo plus path or PR number only. Private companion with file lists: private findings folder (not in any repo).

Classes: L = historical-terminology residue (pattern from the private list); C = credential-shaped strings; I = invention or IP wording (generic words only: patent, trade secret, prior art, disclosure).

| Repo | Files | L files (docs / code) | L comments or bodies | C live-looking | I files | I comments |
|---|---|---|---|---|---|---|
| kiorly-clinic | 14711 | 283 (210 / 73) | 77 of 6629 | 0 | 17 | 2 |
| kiorly-workspace | 3937 | 933 (567 / 366) | 49 of 728 | 0 | 7 | 2 |
| kiorly-backend-components | 1647 | 0 | 0 of 354 | 0 | 0 | 0 |
| kiorly-marketplace | 4732 | 362 (49 / 313) | 78 of 882 | 0 | 5 | 3 |
| kiorly-provider-services | 1019 | 0 | 0 of 224 | 0 | 0 | 0 |
| kiorly-pharmacy | 1437 | 22 (0 / 22) | 14 of 139 | 0 | 0 | 1 |
| kiorly-provider-sites | 276 | 0 | 0 of 48 | 0 | 0 | 2 |
| kiorly-contracts | 955 | 2 (1 / 1) | 5 of 74 | 0 | 0 | 1 |
| kiorly-lab | 1495 | 23 (0 / 23) | 14 of 105 | 0 | 0 | 1 |
| kiorly-radiology | 660 | 19 (0 / 19) | 18 of 100 | 0 | 3 | 1 |
| kiorly-ui-components | 320 | 0 | 0 of 65 | 0 | 0 | 0 |
| kiorly-pay-contract | 123 | 2 (1 / 1) | 2 of 21 | 0 | 0 | 0 |
| kiorly-account | 1011 | 28 (5 / 23) | 16 of 160 | 0 | 3 | 1 |
| kiorly-dental | 486 | 11 (0 / 11) | 13 of 96 | 0 | 0 | 3 |
| kiorly-patient-identity | 66 | 1 (1 / 0) | 1 of 19 | 0 | 0 | 0 |
| kiorly-business-mobile | 1417 | 46 (7 / 39) | 5 of 104 | 0 | 0 | 0 |

Totals: L about 1,732 files and 292 comments or bodies; I 35 files and 17 comments or bodies; C: 0 live-looking.

## Findings
1. L: residue is widest in workspace, marketplace and Clinic (history docs, mailbox files, migration and ratchet tests). Many code hits are intentional guards or rename mappings; not separately verified. Fix forward only (new commits), no history rewrite.
2. C: credential-shaped strings exist in 17 files (Clinic 4, workspace 4, backend-components 4, marketplace 4, provider-sites 1). All 23 matches have placeholder or test shape (pattern tests, fixtures, example values). No live credential identified. No rotation needed on this evidence.
3. I: generic IP words appear in 35 files and 17 comments; the hits are generic terms, not confirmed invention detail. A human read of those locations by the IP owner is still needed before any "clean" claim.
4. Not covered: git history and deleted comments, forks, and GitHub code search (unreliable here, returned incomplete results and was discarded). The repo `vanthor` and non-Kiorly public repos were out of scope.

## Escalation decision
No material exposure found by pattern scan. No founder escalation. Open follow-ups: IP-owner read of the I locations; optional forward cleanup rows for L in workspace and marketplace docs. Any future live-credential finding: report location class only and request a founder-authorised rotation (never self-rotate).
