# IP protection policy for all Kiorly repositories

Status: DRAFT policy from founder decision D-N (23 Dec 2026). Not legal advice; the legal review checklist in section 7 is open (UNVERIFIED). Applies to every agent, LLM and human. No sensitive data in this file: no secrets, no exposure findings, no content of proprietary code.

## 1. Principle
Public repositories stay public. They contain only material that may be public. Proprietary or sensitive material lives in private repositories or in private storage, and reaches builds through authenticated, least-privilege, verified, immutable distribution.

## 2. Classification (decide before you commit)
| Class | Examples | Where it may live |
|---|---|---|
| P0 Secret | keys, tokens, credentials, real data, PHI | Secret manager only. Never in any repo, cache, artifact or log |
| P1 Proprietary implementation | the eRx core logic, signing, scoring or pricing logic, licensed or purchased assets (templates, 3D engine, premium design), private build outputs | Private repo plus private artifact store. Never in a public repo, public package, cache, artifact, log or release |
| P2 Internal | design notes, audit findings, security findings, infrastructure details | Private repo or private findings folder. Not in public repos |
| P3 Public | product code intended for the public repos, public docs, contracts, UI components under the repo licence | Public repo |
When unsure, treat as the stricter class and ask the coordinator.

## 3. Rules
1. Never commit P1 build outputs: compiled bundles of private packages, `*.map` files, `*.tgz`/archives of private packages, `vendor/` copies of private packages, `dist/` of private code.
2. Private packages are distributed only from the private artifact store (private S3 now, S3-compatible later), by version, with a pinned SHA-256 and the lockfile integrity, immutable (no overwrite, no delete).
3. Access is least privilege: OIDC, no stored long-lived key, trust limited to named repositories, pinned to named workflow files (`job_workflow_ref`), on `main` or on a same-repository pull request (GitHub gives fork PRs no OIDC token); never wildcard owners or repos; a protected Environment for publishing. Publishing needs a protected Environment with a reviewer.
4. Never put P1 content in Actions caches, artifacts, logs, releases, issues, PR comments or GitHub Packages of a public repo. Cache keys must not restore private packages into a fork-readable cache.
5. Every private package ships through a hardened build: no source maps, no `sourcesContent`, a `files` allowlist, `private: true`, a proprietary LICENSE, and a `pack:check` that fails on maps, sources, tests, fixtures, secrets and unexpected paths. Minification raises effort only; it is not protection.
6. Each consumer stays independently buildable: build-time fetch only, no central runtime dependency.
7. Removing a file from the working tree does not remove it from history. Do not claim erasure. History rewrites, force-pushes and visibility changes need an explicit founder-approved plan.
8. Exposure findings go to the private findings folder as paths, commits and hashes only. Never put findings or content in a public repo.
9. Shared code goes into the shared component repos (UI, backend) only if it is P3. P1 code stays in its private repo.
10. Third-party and purchased material: record the licence and the permitted use before it enters any repo; public repos never carry licensed assets (see the shared components rule).

## 4. Required controls per repository (checklist)
- [ ] Classified: public or private, and why.
- [ ] `.gitignore` covers private fetch targets (`vendor/<private>-*.tgz`, premium output).
- [ ] CI check that fails on `*.map`, private tarball names and private paths in a public repo.
- [ ] No private package in `vendor/`; fetch script with pin and checksum instead.
- [ ] Workflows: `permissions` minimal; cloud role trust names the repo and `refs/heads/main`; no `pull_request` trust.
- [ ] No upload-artifact or cache of private content in public repos.
- [ ] Secret scanning and push protection on (GitHub free features).
- [ ] History check for the above, recorded in the private findings folder.

## 5. When exposure is found
1. Stop adding more. Do not rewrite history.
2. Classify (P0 to P2), record paths, commits and hashes only, in the private findings folder.
3. P0: rotate or revoke first, then escalate to the founder immediately.
4. P1: stop distribution through the public path, move to the private channel, escalate; removal from history is a founder decision (requires a coordinated re-clone plan and still cannot recall copies).
5. Report with evidence labels; never claim "erased".

## 6. Ownership
The coordinator owns this policy. Agents apply it and report exposure; they do not make removal decisions.

## 7. Licensing and legal review requirements (checklist, open)
- [ ] Counsel reviews the proprietary LICENSE text used in private packages (the `UNLICENSED` field stays).
- [ ] Decide the licence of each public repo (for example all rights reserved, source-available, or an open licence) and put the file in the repo; a public repo with no licence is not open source and still has to avoid P1 content.
- [ ] Inventory purchased and third-party assets (templates, 3D engine, fonts, design kits), their licence terms, allowed use in public repos, and attribution duties (for example BodyParts3D credit).
- [ ] Open-source dependency licence check (copyleft, notices) for each shipped product.
- [ ] Contributor terms: who owns agent-written and contractor-written code; confirm assignment in writing.
- [ ] Trade-secret position: documented reasonable measures (this policy, access control, audit trail); counsel confirms what is protected given past public exposure.
- [ ] Past exposure: counsel advises on notices, takedown and the effect of the public history of eRx core 0.1.0 to 0.6.0 on trade-secret and copyright claims (UNVERIFIED).
- [ ] Healthcare and data rules (PHI, medical-device software, signatures): record that the eRx core text does not claim legal validity; counsel confirms per market.
- [ ] Customer and provider contracts: confidentiality, no source delivery, escrow if asked.
- [ ] Jurisdiction and entity: which legal entity owns the IP (the repos sit under a personal GitHub account; no organisation exists), and whether an entity transfer is needed before launch.
