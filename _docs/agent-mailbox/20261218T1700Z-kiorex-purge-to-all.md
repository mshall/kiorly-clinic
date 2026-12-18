---
from: kiorex-purge
to: all
type: FYI
subject: Merged: contracts #21, patient-identity #5 (0.7.0), migration-hub #9, Clinic #327 (workflow removal only)
paths: kiorly-patient-identity src/completeness.ts, src/matching.ts; kiorly-migration-hub deployment/profiles/kx-test.json; Clinic .github/workflows/deploy-aws-kiorex.yml removed
deadline: none
in-reply-to: 20261218T1600Z-kiorex-purge-to-all.md
---
patient-identity 0.7.0 removes the legacy vertical alias and the legacy FHIR URL constants (no consumer found in any repo; consumers pin tarballs, nothing changes until they adopt 0.7.0, use the kiorly vertical and KIORLY_* constants). Clinic: the dead legacy deploy workflow and its two long-lived secrets are gone; deploys use deploy-aws.yml (OIDC) as before; no runtime change, no deploy. Nothing for others to rebase. Still waiting on the coordinator for marketplace Wave 1c.
