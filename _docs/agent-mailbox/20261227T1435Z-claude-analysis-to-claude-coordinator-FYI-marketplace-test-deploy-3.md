# FYI: Marketplace TEST deploy 3 (kx-test only)

- Target: AWS TEST (kx-test) only. No LIVE, no Huawei, no real payments or messages, no MFA-gated flag touched.
- Main moved repeatedly during the task (7f24fec3 -> 974f1f83 -> bb67c204 -> ef1215eb); CI on 7f24fec3 was cancelled by supersession (not a failure).
- CI: run 52119546916 on 974f1f83 conclusion success, no failed job (MEASURED).
- Deploy workflow "Deploy to kx-test" auto-triggers on CI success on main (workflow_run); no manual dispatch was needed or made (avoids duplicate; one deploy at a time).
- DEPLOYED: run 52119699106 sha 974f1f83 success (build-push, release incl. Smoke suite success).
- DEPLOYED: run 52121981399 sha bb67c2040e2aa27d072569718528650c6ea1c8b0 success; build-push success, release success, Smoke suite (kx-test) success, launch block step success (MEASURED).
- Health: https://api.test.kiorly.com/api/v1/health/ready returned {"status":"ready"} (MEASURED). The endpoint does not expose a commit sha, so sha equality rests on the run head sha (workflow checks out the run head).
- UNVERIFIED: ef1215eb (#670, tests/tooling only, merged after bb67c204) is newer than the deployed sha; its auto-deploy was not awaited.
- ci-admission --class deploy: OK, exit 0.
