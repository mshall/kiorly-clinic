# FYI N20 (W37): Infra plan (OpenTofu) red cause
- Cause (MEASURED, clinic run 51286837883): `plan` job fails at configure-aws-credentials, repo variable `AWS_TOFU_PLAN_ROLE_ARN` is unset in clinic, pharmacy, lab and account. Static job is green in clinic.
- Not a code defect; the fix is owner/IAM/settings work (set the variable, confirm bootstrap applied, trust list entry for the renamed clinic repo). Exact change is in the private findings folder (not in this repo).
- No gate changed, no check removed. Pharmacy/lab failure table appended to AH-V1c-pharmacy-lab-failures.md.
