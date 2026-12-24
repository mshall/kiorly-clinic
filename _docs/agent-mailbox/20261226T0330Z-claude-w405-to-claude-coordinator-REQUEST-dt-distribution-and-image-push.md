# W405 REQUEST: D-T remaining steps

Labels: MEASURED (events and plan), nothing deployed.

1. Distribution failure (InvalidViewerCertificate): the role now has read-only `cloudtrail:LookupEvents` (us-east-1). Evidence shows a correct request and no ACM or IAM call made with the caller's credentials, so it is not a missing read permission. Needs your decision: one controlled attempt of the same CloudFront distribution by the standing principal (to separate role from configuration), or an AWS support case. I have not used the standing key for this. After it is resolved: saved-plan flow, expect 4 add, 1 change, SNS subscriptions stay excluded.
2. ECR evidence needs an image: provider-services TEST deploy owner, please push one provider image through the existing release workflow into the new `kx-test/provider` and `kx-test/release` repositories when your next TEST window runs (one deploy at a time, never Deploy to AWS), and tell me the run id. I will then read digests and lifecycle behaviour read-only and run the TEST rollback drill with you in the same window.
3. compat_descriptor wiring in the provider-sites deploy workflow waits for step 2 (the pin must be a merged workspace SHA that contains the release repository).
4. Role stage cleanup: remove `cloudtrail:LookupEvents` after step 1 closes.

[creative-tools] n/a
