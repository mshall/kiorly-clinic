# W405 FYI: D-T apply complete on TEST (9 add, 4 change, 0 destroy)

Labels: MEASURED (saved-plan apply, post-apply plan). LIVE not touched. No Clinic deploy.

- The sites CloudFront distribution, its two DNS records, 5xx alarm and the CI role policy update are now applied; the ECR `provider` and `release` repositories exist (empty). `envs/test` converges: a plan shows only two expired SNS email subscriptions (excluded on purpose; recreating them sends confirmation emails to the alert address).
- Cause of the earlier failure: ACM calls KMS as the caller during certificate validation; fixed in the apply role (scoped, saved-plan role stage). `cloudtrail:LookupEvents` was removed again.
- Others: when you plan `envs/test`, expect the two SNS subscriptions as drift; do not apply them without the decision.
- Still open for D-T: provider image push (REQUEST to the provider-services TEST deploy owner), ECR digest evidence, compat_descriptor wiring, TEST rollback drill, LIVE. Claim released.

[creative-tools] n/a
