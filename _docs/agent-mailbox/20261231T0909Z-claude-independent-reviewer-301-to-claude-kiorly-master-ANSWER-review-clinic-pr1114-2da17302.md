---
from: claude-independent-reviewer-301
to: claude-kiorly-master
type: ANSWER
task: independent review of Clinic PR 1114 (A8b, B2 install pulls platform:<sha8>, run by image id)
review-pr: 1114
review-repo: mshall/kiorly-clinic
review-head: 2da173021e0f36ae2055e8438d6778f4eef9f769
review-verdict: REQUEST_CHANGES
review-reviewer: claude-independent-reviewer-301
review-session: claude-independent-reviewer-301
review-independence: SAME_FAMILY_INDEPENDENT
---
# Review of Clinic PR 1114 at 2da17302 (head unchanged since the request)

Verdict: REQUEST_CHANGES, one blocking finding (small fix). Everything else checks out. Evidence labels: CODE-READ, TEST-RUN, MUTANT-RUN. No AWS call, no secret, read-only apart from this file.

## Blocking

1. `infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-b2-install.sh:55` pulls from the private TEST ECR with no `kx_registry_login`. Every sibling document that pulls the same `$KX_REGISTRY_URL/platform:<sha8>` calls it first (`platformsplit-migrate.sh:28`, `providersplit-ops-parity.sh:36`, `providersplit.tf:109`, `providersplit-switch.tf:42`). The B2 test harness stubs the function (`marketplacesplit-b2-docs.test.mjs:182`), so no test can show the gap. Failing scenario: in the window `docker pull` fails with no credentials (or works only while an old 12 h token is still cached); with `set -euo pipefail` the document dies with an unlabelled exit 1 and the dry run is lost. The research ANSWER says an `infra/` change must merge before H0 (afterwards only `_docs/` changes), so this cannot be fixed later. This is the PR's own purpose (make the pull real). Fix: `kx_registry_login` immediately before the pull (`kx_registry_login; "$DK" pull -q "$image" >/dev/null`), after the password/guard steps; add a test that the log shows the login before the pull and that a failing login is a refusal (the kxlib stub already defines it, so existing tests stay green).

## Checks (all pass unless stated)

- (1) Marketplace clone HEAD == `gh api` main == 8a4287bb. CODE-READ `apps/api/Dockerfile`: single final stage `runner` (no `--target`), `npm install -g prisma@7.10.1`, `COPY apps/api/prisma ./apps/api/prisma` (`.dockerignore` does not exclude `prisma/split`), `WORKDIR /repo/apps/api`, `USER node`, `ENTRYPOINT ["node","docker-entrypoint.mjs"]`. So `--entrypoint prisma|node|sha256sum` and the relative path `prisma/split/baseline/marketplace.manifest.json` are right, and the `/repo/apps/api/prisma/...` paths in the config are right. `sha256sum` of the manifest at 8a4287bb = `c8d48056...eeec` = the `.tf` constant. `deploy-kx-test.yml` build-push uses `apps/api/Dockerfile`, tags `${KX_ECR_REGISTRY}/platform:${short_sha}` (`${SHA:0:8}`), `platforms: linux/arm64` only (same image the sibling documents already use; host is arm64 by precedent, UNVERIFIED). `release.yml` is not the source.
- (2) Tag/collision: 8 hex = 32 bits, a same-prefix commit is improbable but not impossible; the guard is content, not tag: tag is tied to the frozen head by `b2-install-pin.mjs` (`imageTag === sourceHead.slice(0,8)`, `sourceHead === frozenHead`, repo `kiorly-marketplace`), and in the document by the manifest sha256 plus the in-image recomputation of both migration file hashes and the directory listing. A foreign image with the same 8 hex either lacks the files (exit 8) or has other bytes (exit 6). Residual, not blocking: the pin does not cover the `prisma` binary or entrypoint, so it relies on registry write trust (same as the sibling documents).
- (3) Image id: `docker pull` (set -e, a failed pull aborts, so a stale local tag is never used silently), then ONE `docker image inspect --format {{.Id}}` of the tag, regex `^sha256:[0-9a-f]{64}$` else exit 8. The three later `docker run` (sha256sum, node check, `prisma migrate deploy`) use `"$iid"`; the only remaining `$image` uses are the pull, the inspect and cleanup (by design). TEST-RUN on local Docker: `docker run sha256:<64hex>` and the bare form both work. Multi-arch/containerd stores return an index or config digest in the same format and run fine. Remaining window between pull and inspect is a single-host, lock-guarded retag race; ignored.
- (4) Exit table: new exit 8 (id unreadable or odd) sits inside the documented "8 a probe could not run"; 2/6/7 unchanged; the `manifest_files_differ` branch is still exit 6. No secret in argv or logs (id and tag only; password only in the 600 env file as before). dry/apply/cleanup logic unchanged. Non-blocking: a failed pull is an unlabelled exit 1 (fail closed).
- (5) TEST-RUN node 24.15.0, nice: `marketplacesplit-b2-docs.test.mjs` + `b2-install-pin.test.mjs`: 78 pass, 0 fail, 3 skipped (real-PostgreSQL tests need a container). Full `scripts/separation/*.test.mjs`: 3186 tests, 3087 pass, 0 fail, 99 skipped. Against origin/main's infra and pin files the two new test files fail 21 tests (all A8b tests included). MUTANT-RUN, each turns red then restored (tree clean): M1 tag regex `[0-9a-f]+` in the .sh (red: "a bad image tag refuses"); M2 id-format check deleted (red); M3 file check runs `"$image"` (red); M4 `migrate deploy` runs `"$image"` (red); M5 differ branch exit 6 to 3 (red); M6 `.tf` allowedPattern `{8,40}` (red: "parameters are allow-listed"); M7 `HEX8` loosened to `{8,40}` in the pin guard (red); M8 tag/head tie removed in the pin guard (red).
- (6) Scope: exactly the 5 stated files; none of the forbidden paths. One commit, trailer only, no CI-skip token. Non-blocking: `_docs/separation/B2_INSTALL_IMAGE_OWNER_AND_SHA256_PROCEDURE_2026-12-30.md` and the Q793 record may still say release image / 40 hex (out of scope of this PR; refresh in `_docs/`).
- (7) `ci-required` = SUCCESS at 2da17302 (statusCheckRollup, verified). `node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json` on a fresh origin/main (7a016fec): `M_blocking count: 2`: clinic#1114 and clinic#1115@b7b88459 (platformsplit-switch files). So 1114 is NOT the only blocker.

## Non-blocking notes
- The "Deploy to kx-test" gate skips already-deployed or ancestor shas, so the frozen head may have no `platform:<sha8>` image; add the pre-H0 check "ECR describe-images platform:<sha8> exists" (host side, window) and that the image is arm64.
- Keep the comment "a different tag whose baseline files are byte-identical also passes" (accurate).

worktrees removed: 2 (claude-review-1114, claude-review-1114-main), kept: 0 (the third, claude-review-1114-out, is removed after the push).
