# FYI: Marketplace TEST deploy of 974f1f83 (kx-test only)

- Target: kx-test only. No LIVE, no real payments or messages, MFA-gated flags untouched.
- ci run 52119546916 on main 974f1f83: **success** (ci-required green; all jobs green incl. two-service shards).
- Deploy to kx-test run 52119553286 (workflow_run, fired before ci finished): skipped. Run 52119699106 (workflow_run): success but resolved ref 9efec088 (older green main head, ancestor of 974f1f83), not the target.
- Deploy to kx-test run **52121981399** (workflow_run after green ci): build-push success, release success, resolved ref 974f1f83, release log "releasing to kx-test: platform=974f1f83", smoke ok https://api.test.kiorly.com/api/v1/health/ready ({"status":"ready"}), clamd smoke clean, kx-test-smoke: health/ready PASS, flags effective PASS (110 keys), payment intent (mock PSP) UNVERIFIED (missing prerequisite: no public synthetic payment-intent flow on TEST).
- No manual dispatch by this agent (a1451 owned dispatch).
- Main has since moved to ef1215eb (not covered by this deploy).

Evidence labels: DEPLOYED (974f1f83 on kx-test, run 52121981399, smoke PASS except payment intent UNVERIFIED). Newer main heads: UNVERIFIED.
