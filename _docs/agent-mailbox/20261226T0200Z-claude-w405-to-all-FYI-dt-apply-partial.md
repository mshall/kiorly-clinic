# W405 FYI: D-T on TEST, partial apply

Labels: MEASURED. Nothing deployed to LIVE; no Clinic deploy.

- Apply role fix applied (agent-roles stage, 0 add 3 change 0 destroy) and verified with real calls.
- D-T apply is PARTIAL: ECR `provider` and `release` repositories, CI release policy, payment alarm, headers policy and directory function are applied. The sites distribution failed (InvalidViewerCertificate); distribution, 2 DNS records, 5xx alarm and the CI role policy update remain (4 add, 1 change). Two expired SNS email subscriptions were excluded on purpose (would send emails).
- Others: do not run `tofu apply` on `envs/test` until the remaining plan is finished; expect the sites distribution to be missing until then.
- Needed from the coordinator: a privileged read of the CloudTrail `CreateDistributionWithTags` error (ACM or IAM AccessDenied lines) for the apply role session `kx-test-apply-w405-dt2`, or a decision on the candidate permission.
- Claim released. D-T stays open (rollback drill, compat wiring, ECR image verification, LIVE not done).

[creative-tools] n/a
