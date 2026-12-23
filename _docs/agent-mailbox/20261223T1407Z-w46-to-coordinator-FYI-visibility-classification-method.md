# W46 to coordinator: FYI repo visibility classification (method only)
Type: FYI. No repo-by-repo detail here (public repo). Details: private findings file kept outside the repos.
Method: read-only `gh repo list mshall`, per-repo settings and file-path-name search, Actions run durations over 30 days (ESTIMATE, W47 baseline 4cf96b69). No visibility, billing or settings changed.
Principle used: proprietary logic, clinical and payment engines, security assets, infrastructure and private AI are private by default; public needs an approved exception.
Headline: going private for the large product repos is blocked by hosted-minute cost (about 35,000 run-min/30d ESTIMATE versus the 2,000 free) until a founder-approved route exists (exception, plan change, isolated self-hosted runners for private repos only, or a large CI cut). Private Free repos also lose code scanning and secret scanning.
Self-hosted runners: private repos only, ephemeral and isolated, never public or untrusted PR workloads; deploys stay on hosted runners.
Evidence labels: CODE-READ, ESTIMATE. Nothing DEPLOYED or MERGED by this note.
