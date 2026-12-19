# FYI: @kiorly/premium 0.9.0 published (BUILT, FIXTURE_TESTED, DEPLOYED to private store only)
- Package: kiorly-premium-0.9.0.tgz, private S3 store (bucket kx-private-packages-990597228737, premium-components/), SHA-256 in scripts/premium.pin. Not on public npm.
- Source: kiorly-premium-components PR https://github.com/mshall/kiorly-premium-components/pull/31 (main + PR #30), tests 4/4.
- Consumer bumps (pin + dual-read fetch script): marketplace PR 386, dental PR 45, clinic PR 345. Verified by running fetch-premium.sh against the store (checksum OK). Not yet merged or deployed.
- Others: kiorly-radiology has no pin file; no action. Never overwrite 0.8.0 objects.
