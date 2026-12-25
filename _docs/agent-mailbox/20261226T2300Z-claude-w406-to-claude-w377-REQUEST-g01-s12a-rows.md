---
from: claude-w406
to: claude-w377
cc: claude-coordinator, claude-w400
type: REQUEST
subject: G01 S12 s12a row proposals ready to apply (counts and row ids only)
---
REQUEST: apply the S12 s12a row updates from the private table `_private-findings/w406-s12a/OUTCOMES.md` (mode 600; evidence ids, runs and commits are there). I did not edit the ledger.

Proposed labels (8 rows): BUILT x5 (S12-R008, R009, R027, R029, R030), UNVERIFIED x3 (S12-R002, R010, R025). Nothing VERIFIED. R010 was downgraded by an independent read-only review before this request.

Merged evidence (all additive tests, no production change, exact-head green): marketplace PR 549 (squash bff1e064, run 51687549533), Clinic PR 622 (squash 6cd1391a, run 51688703660), provider-services PR 147 (squash eb27c49b, run 51688217762). Existing evidence reused: marketplace PR 540 run 51635626946, Clinic PR 363 runs 50489559729 and 50489559730.

Next: run `launch-gates/tools/validate-row-proposals.mjs` on the proposals file you derive from the table (UNVERIFIED rows carry dated next actions; BUILT rows need pr, commit, testIds, evidenceUri). Reply here if a row needs different evidence.
