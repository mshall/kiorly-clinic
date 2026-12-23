# Release and dependency policy (D-F, binding for every Kiorly repo)

Status: written 23 Dec 2026 by W48 under founder directive D-F. Evidence: `audits/D-F_RELEASE_MATRIX_2026-12-23.md`. Nothing here is DEPLOYED; the release workflows referred to are BUILT in open PRs (kiorly-workspace#520, kiorly-radiology#58) and have not been run.

## 1. Principles

1. Every repo builds, tests, releases, deploys, upgrades and rolls back on its own. No synchronized releases, no central release repo, no shared workflow that must run for a repo to ship. A shared library never pushes a version into a consumer: the consumer pulls, by its own PR, when it chooses.
2. A released version is immutable. Its tag is never moved or deleted, its artifact is never overwritten or re-packed under the same version.
3. An inconsistent version is never "fixed in place". Publish a new version, keep the old one, and record the inconsistency (section 9).
4. Every consumed artifact is identified by version + source commit + sha256, and the sha256 is checked by the consumer.

## 2. SemVer

- `MAJOR.MINOR.PATCH`. 0.x packages may break in a minor, but say so in the changelog.
- PATCH: no change to public types, wire shapes or behaviour that a consumer can observe (bug fix, tooling).
- MINOR: additive only (new optional field, new export, new event). Adding `owner?` to `FeatureFlagDef` is a MINOR (it was shipped without any bump: the defect that triggered this policy).
- MAJOR: any removal, rename, narrowing or changed meaning, and any wire-name change. A MAJOR needs a dual-support or migration window (section 10) unless the founder records an exception.
- The version in `package.json`, in source constants that expose it, and in the changelog must agree, or a test must state why not (known exception: `FRAMEWORK_VERSION` 1.11.0 in vertical-framework, decision pending, see matrix).
- Product services (marketplace, provider, clinic, pharmacy, lab, radiology, dental, account, migration hub) release by commit: image tag = git sha (as today) and, when a release is cut, a CalVer tag `vYYYY.MM.DD-N`. Their API contracts are versioned separately (`/v1` plus the contracts package).

## 3. Tags and releases

- Shared libraries: tag `<package>-v<version>` (or `v<version>` where the repo holds exactly one package, e.g. contracts, pay-contract, patient-identity, ui-components). Examples: `kvf-v2.0.1`, `commerce-kernel-v0.1.4`, `engines-v1.0.0`.
- A tag is created only by the release workflow, on the exact commit that was built, tested and attested. Hand-made tags are allowed only for back-filling history (section 9) and are recorded in the matrix.
- Protected tags: GitHub Free supports tag rulesets on public repositories. Add a ruleset per repo for the patterns above: block deletion and non-fast-forward updates (blocks moving a tag). If a ruleset cannot be created, the release workflow's "tag or release already exists: stop" guard is the control and the gap is listed in the matrix. Creating rulesets is a repo-settings change: owner and founder decision, not done by W48.
- Each tag has a GitHub Release with: tarball, `.sha256`, CycloneDX SBOM, release notes taken from the changelog, source commit, verify command.

## 4. Immutable artifacts

- The release asset is the canonical copy. A committed `vendor/*.tgz` in a consumer is a second copy and must match the release asset sha256.
- Never rebuild and replace a published file. A rebuild is allowed only to PROVE reproducibility (`--expect <sha256>`); the result is compared, not published.
- Unreferenced old tarballs are removed from consumers after a reference check (AH-D2 N23); the release asset remains.

## 5. Exact pins and integrity

- Shared libraries: production `dependencies` are exact versions (no `^`, `~`, `*`, `latest`). Peer ranges are allowed and must be documented. Build tooling that decides the output (the TypeScript compiler) is pinned exactly: in `devDependencies` with a committed lockfile, or in the `npx -p typescript@X.Y.Z` call when the package has no lockfile. Floating `typescript@5` is forbidden.
- Library repos commit a lockfile and build with `npm ci`. A build that runs `npm install --no-package-lock` (currently pay-contract and patient-identity inside the `libs.lock.json` builders) is a gap, tracked in the matrix.
- Product applications: ranges in `package.json` are acceptable only with a committed lockfile and `npm ci` in CI and in the Dockerfile. The lockfile is the pin.
- Consumers pin each shared artifact by exact version AND sha256 in `libs.lock.json` `vendored` (pattern: marketplace `scripts/vendor-integrity.mjs`, fails closed on a missing, extra or mismatching digest). Build-from-SHA entries (`libs` map) pin the full 40-character commit.
- GitHub Actions: third-party actions by full commit SHA in release and deploy workflows. Reusable workflows from another Kiorly repo by SHA, never `@main` (today every `deploy-kx-test.yml` uses `kx-test-release.yml@main`: gap).
- Container images are tagged by commit sha; ECR tag immutability should be on (UNVERIFIED today; infra owner).

## 6. Provenance, signing and SBOM (GitHub Free only)

- Provenance: `actions/attest-build-provenance` (SHA-pinned) on the tarball and the SBOM in the release workflow. Works in public repositories on GitHub Free; verify with `gh attestation verify <file> --repo mshall/<repo>`. Private repositories would need a paid plan: not used.
- No separate signing key. The attestation is a Sigstore-signed statement bound to the workflow run; no key management, no new cost.
- SBOM: CycloneDX 1.5 from `npm sbom --sbom-format cyclonedx --sbom-type library` (built into npm 10+, no new dependency, verified on Node 24 / npm 11). Attached to the release and attested. It is not reproducible (timestamp, uuid), so it is not part of the tarball and not compared byte for byte.
- Provenance inside the package: packages that can carry it add `PROVENANCE.json` (repository, source path, commit, compiler), as vertical-framework 2.0.1 does.

## 7. Reproducible builds

- Same commit + same pinned toolchain + two clean builds must give byte-identical tarballs. Each library repo runs a check in CI on every change that touches it (`scripts/repro-check.mjs` in commerce-kernel, `scripts/kvf-repro-check.ts` in radiology) and the release workflow repeats it.
- `--expect <sha256>` rebuilds a historical commit and compares with a published artifact. W48 results: contracts 2.0.0, pay-contract 2.0.0, patient-identity 0.5.0, vertical-framework 2.0.0 (113f773), commerce-kernel 0.1.3 and ui-components 0.5.0 (release asset) all reproduce byte for byte (MEASURED, matrix).
- npm pack normalizes file times; do not add timestamps, absolute paths or host names to a package. The commit hash may be embedded (PROVENANCE.json); then "same commit" is the equality condition.
- A package that cannot be made reproducible must say why in its README and use attestation as the only integrity proof.

## 8. Changelog, compatibility and contract tests

- Each shared package has `CHANGELOG.md`, newest first, one entry per version with the date, the kind (additive, breaking, tooling) and consumer impact. The release workflow takes the release notes from it, so a release without a changelog section has empty notes and fails review.
- Automated changelog: generated release notes come from the changelog section of the tagged commit (no extra tool). `engineering-advanced-skills:changelog-generator` style generation from commits is optional and never replaces the written entry.
- Consumer-contract tests: each consumer keeps a pin test (artifact in `vendor/` = version in `package.json` = digest in `libs.lock.json`) that FAILS, not skips, when the source is unknown (AH-D2 F3). Service APIs: OpenAPI old-vs-new diff against the previous tag (AH-D2 action 3). Events: the growth baselines in contracts.
- A library change that alters a public type or wire shape ships with a test in the library that fails on the old shape (compat test) and, for contracts and pay-contract, passes the existing compat gates.

## 9. Correcting an inconsistent version

Triggers: the same version string names two contents (vertical-framework 2.0.0), a tag or a release asset does not match what consumers vendored (ui-components 0.5.0 in marketplace), a version was published without its changes.

Procedure (no tag moves, no file overwritten):
1. Freeze: do not touch the old tag or tarball. Record the facts (versions, commits, sha256 of each content) in the package changelog under the OLD version as an "audit note" and in the matrix.
2. Publish a new version (normally PATCH or MINOR) built by the release workflow from the commit that holds the correct content. The changelog says "corrects X" and what differs.
3. If the old version is defective for consumers, mark it deprecated: GitHub release edited to "pre-release" with a deprecation banner in the notes (the asset stays), changelog line "DEPRECATED: use X". Never delete the release or the tag.
4. Consumers move by their own PR (section 10); the matrix lists who is still on the old version.
5. Back-fill tags for historical versions only on the true source commit, named so they cannot be confused (for example `kvf-v2.0.0` at `113f773`), after the reproducibility proof (`--expect`). Never on a commit that was not proven.

## 10. Independent release cycles, upgrades and deprecation

- Upgrade is consumer-initiated: bump the pin (version + sha256), run the repo's own tests, merge. No automatic propagation (AH-D2: satisfied today, keep it). A weekly non-blocking proposal issue (AH-D2 action 7) may list pins outside the window; it opens no PR in a consumer.
- Support window for shared libraries: the latest MAJOR and the previous MINOR line; a consumer may lag by at most one MAJOR for 90 days while the producer keeps the old line receiving fixes. A MAJOR that requires peers to move together (as contracts 2.0.0 did) needs a founder exception recorded in the decision register.
- Deprecation: announce in the changelog and the release notes, keep the old API working for the window (default 90 days), add a runtime or lint warning where possible, remove only in a MAJOR.
- Rollback of a consumer: re-pin to the previous version and sha256 (a normal PR) and re-release the consumer with its previous image tag. Rollback never requires another repo to move.
- Product deploys: one repo's deploy never waits for another repo's release. The existing TEST host lock (S3 lock in the shared release script) serializes the host, not the releases; it stays but the workflow reference must be pinned (section 5).

## 11. Where each rule is enforced

| Rule | Mechanism | State |
|---|---|---|
| exact compiler | build script / lockfile + test | commerce-kernel#520, vertical-framework radiology#58 (open PRs); others listed in the matrix |
| byte-identical rebuild | repro-check script in CI | same two PRs; other libs not yet |
| tag + release + sha256 + SBOM + attestation | manual-dispatch release workflow, main only | same two PRs; ui-components has a release workflow without SBOM/attestation |
| consumer digest check | `vendor-integrity.mjs` + `libs.lock.json vendored` | marketplace only |
| immutable tags | tag ruleset + workflow guard | guard in the two new workflows; rulesets not created (needs owner/founder) |
| deprecation and correction | this document, section 9 | policy only |

Review owner: coordinator. Change this document only by PR with a changelog line at the bottom.

## Changelog of this document
- 23 Dec 2026: first version (W48, D-F).
