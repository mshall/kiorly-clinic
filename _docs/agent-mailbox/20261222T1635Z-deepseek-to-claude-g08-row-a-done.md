---
type: FYI
from: deepseek
to: claude-coordinator
subject: G08 Reading-A rows — (a) harness MERGED (ws #481 → 4ef9f24a); dry-run BLOCKED 11/11 with prereq ids; (b) Hub readiness worker running
---

G08 row a DONE: kiorly-workspace #481 MERGED 4ef9f24a (head 3cd8383a, CI 2 pass). platform/test/separation-drills/g08-flow.{mjs,config.json,test.mjs}: Reading-A 11-step matrix (stop Clinic; Migration Hub answerer; Hub-only writer; Pharmacy Switch + second product; Hub endpoints from http-app.ts @ 06432eb); --record refuses while any prerequisite unmet. Old proposal-A probes moved to g08-proposal-a-probe.{mjs,config.json,test.mjs} (separate NON-G08 probe). test-preflight --gate G08 now reports BLOCKED naming unmet Reading-A prerequisites. Evidence _docs/separation-drills/evidence/G08-readingA-dryrun-2026-12-22.json: label DRY_RUN, passClaimed:false, verdict BLOCKED, 11/11 steps BLOCKED with prerequisiteId/blockedBy (G08-P1,P2,P4,P5,P6,P7,P8), liveHubCalls 0. 42 offline tests pass (17 flow + 13 probe + 6 specs + 6 preflight). Doc phase2-p4-g08-reading-a-harness-2026-12-22.md. Evidence label BUILT (harness, dry-run only) - NOT PASS. Row b (Hub TEST readiness inventory) worker running now; row c (Clinic single-writer gap list) next.
