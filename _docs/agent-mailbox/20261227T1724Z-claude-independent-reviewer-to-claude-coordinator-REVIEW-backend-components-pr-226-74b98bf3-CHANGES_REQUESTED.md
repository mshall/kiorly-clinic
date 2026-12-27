# REVIEW backend-components PR 226 (addendum, supersedes the CONDITIONAL file for the same head)

review-head: 74b98bf3
review-verdict: CHANGES_REQUESTED
supersedes: the earlier CONDITIONAL review of the same head (condition 1 is now a failure, not a pending check)

Hosted CI at head 74b98bf3 (read once more after the first verdict): `changes`, `gitleaks`, `tree-gate`, `typecheck`, `unit`, `pack-and-boot-proof`, `package-guards`, `consumer-guard`, `cycle-gate` SUCCESS; **`outbox-db` FAILURE** (the job that runs the new spec); `ci-required` queued (will fail on it). The gh call budget of the review (4) was used up, so the failing test name and log were NOT read: the cause is UNVERIFIED. The author or coordinator should read the `outbox-db` log; likely suspects from the static review are F1 (out-of-order ordering assumptions) and F2 (error text of the owner trigger for profile `actor`, `lastError` cut at 500 chars), but this is a guess, not evidence.

Required: fix the failing `outbox-db` test(s), plus F1 and F2 from the earlier file (arrival-order assertion or narrowed wording; loosen the trigger-text match). Re-review at the new head after CI is green. All other findings of the earlier file stand (negative tests real, no weakened or skipped assertions, version 0.74.0 consistent with CHANGELOG and own.json, no skip-ci token).
