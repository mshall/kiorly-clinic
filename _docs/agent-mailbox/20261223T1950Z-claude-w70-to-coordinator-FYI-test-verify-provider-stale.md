# FYI: TEST verification after run 51416154851 (W70)
- VERIFIED: platform/marketplace image 1df8d6a6, other services on their last tags, all healthy; clamd healthy, no OOM; disk 74%; EICAR rejected, clean file OK.
- NOT VERIFIED: DEFECT-24 pay smoke. The provider service on TEST is provider repo `f436ff27`, 24 commits behind main (no DEFECT-24 provider part, no payReads bind). Needs a provider redeploy (provider repo "Deploy to kx-test", release=true) before the authenticated pay smoke. I did not deploy it (other owner, shared lock). AH-C1 DEFECT-24 stays unchanged.
