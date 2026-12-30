# Shared-package release coordination (runbook, one page)

Founder closure directive item 3 (30 Dec 2026). Goal: no more version and CHANGELOG collisions on `kiorly-backend-components` (BC), `kiorly-ui-components` (UI), `kiorly-contracts` (CT), with the least new tooling. Does not touch any merge gate, launch guard, safe-merge or required check. Labels: IMPLEMENTED = on `main` of the named repo; DRAFT = on an open PR; PROPOSED = not built.

## 1. Ground truth (measured with `gh` on 2026-12-30)

| Topic | BC | UI | CT |
|---|---|---|---|
| Version | `package.json` 0.110.0 (`@kiorly/platform` and `@kiorly/flag-snapshot` share it) | 0.11.0 | 2.30.0 |
| CHANGELOG | `CHANGELOG.md`, `## <version> (...)` newest first; 5 stacked `## Unreleased` sections on main | same shape; heading `0.9.0` appears twice | same shape; `1.88.1` sits above `2.30.0`; 2.22 to 2.25 out of order |
| Release | tags `platform-v0.17.1` last; workflows `release-platform-artifact`, `release-schema-source`; consumers pin a commit SHA | `release.yml`, tags to `v0.11.0` | manual `release.yml` (dry run default), tags to `v2.15.0` |
| Open PRs bumping | stale slots: PR 177 (0.94.0), PR 141 (0.9.0) vs main 0.110.0 | none | stale: PR 40 (2.5.0) vs main 2.30.0 |

Who pins what: Marketplace `libs.lock.json` `platform {ref SHA, version}` plus `vendored {tarball: sha256}`; Provider Services same shape (pin `fe63271f`, 0.101.0, nine minors behind); Clinic vendors tarballs by file name (`vendor/kiorly-contracts-2.30.0.tgz`, `kiorly-ui-components-0.9.0-rc.2.tgz`, ...). Releases after the tags above were never cut, so "released" in practice means merged on main and pinned.

Collision evidence: BC PR 274 went DIRTY on the CHANGELOG `Unreleased` section when PR 273 merged (union merge `d93a9089`, PR comment); PR 275 existed only to renumber 0.109.0 to 0.110.0; 0.104.0 never landed (0.103.0 then 0.105.0); PRs 277 and 280 (Q-809) stack two sections for one rule, PR 280 superseding 277. Not individually checked for the other PRs. Of the last 20 merged BC PRs (260 to 280, 268 absent) all touched CHANGELOG or `package.json`, so every concurrent pair is a potential conflict.

## 2. Mechanism (smallest set)

| Part | Rule | Status |
|---|---|---|
| Version reservation | One row per package+version in `docs/RELEASES.md` of the repo, status RESERVED or RELEASED; `npm run check:releases` rejects two holders for one version | BC IMPLEMENTED (BC PR 278, merged 2026-12-30T15:17Z, `tools/release-reservations.mjs`); UI and CT PROPOSED (copy the file unchanged, small PR each) |
| Changelog fragments | No CHANGELOG edit in a feature PR; add `release-fragments/<branch-slug>.md` (`package:`, `bump:`, body); the releaser merges fragments into one section under the reserved version and deletes them | BC format IMPLEMENTED, but open PRs still edit CHANGELOG (adoption gap); the fragment-to-CHANGELOG release step is PROPOSED (a ~40-line node script, run by the owner at release) |
| Release order | CT, then BC (pins CT), then UI (independent, before a product that needs it), then product repos | IMPLEMENTED as text (BC `docs/RELEASES.md` section 3); PROPOSED: enforce nothing, a human order only |
| Ownership | `claude-coordinator` arbitrates slots and flips RESERVED to RELEASED; PR author merges own PR; a major bump needs the mailbox migration note first (AGENTS.md shared-components rule) | IMPLEMENTED as text |
| Independent version validation | `scripts/ci/check-shared-package-versions.mjs` (Clinic, read-only, `gh api` GET only; full semver incl. pre-release; prints no input-derived free text): CHANGELOG duplicate (whole file) or out-of-order heading (newest 10, ERROR), gap inside newest 10 (WARN), stacked Unreleased (WARN), `v`-prefixed or malformed heading (WARN); two open PRs bumping to one version or a bump already on main (ERROR), bump not equal to next (WARN); consumer pin whose version differs from `package.json` at the pinned SHA or whose SHA is not on main (ERROR), pin lag (INFO). Pagination follows pages until a short page (cap 20 pages). Exit codes: **0** fully checked and clean, **1** fully checked with at least one ERROR, **2** could not check or incomplete (gh missing, HTTP 401/403/5xx, CHANGELOG missing or without release headings, PR list truncated at the cap, unreadable version, lock file or compare status, bad usage); 2 wins over 1 and the script never exits 0 unless the check was complete | BUILT and merged to `main` (Clinic PR 1072, `c9fd055ba`), tests in `scripts/ci/check-shared-package-versions.test.mjs`, red-first; mutation run over the whole logic of the script, count in the PR description and in the review request (a committed mailbox record), not a CI check; NOT a required check, wired into no workflow, not run by `npm run test:unit`. PROPOSED, not built: stacked PRs (base other than `main`), already-published-but-not-on-main versions, order check beyond the newest 10 headings |
| Tarball sha256 vs published artifact | Compare `vendored` sha256 with the release artifact of the same version | PROPOSED, and only possible where a release exists (BC to 0.17.1, UI to 0.11.0, CT to 2.15.0); until releases are cut, the pin SHA plus its sha256 in `libs.lock.json` is the only anchor |

### 2a. Exit codes of `check-shared-package-versions.mjs` (DRAFT, PR 1072; usage `node scripts/ci/check-shared-package-versions.mjs [--window N]`)

| Exit | Meaning | Examples |
|---|---|---|
| 0 | Fully checked and clean (WARN and INFO allowed) | no ERROR, no INCOMPLETE |
| 1 | Fully checked, at least one ERROR | duplicate or out-of-order heading, two PRs bumping to one version, stale bump, pin version mismatch, pin not on main (`ahead`, `diverged`, or HTTP 404 on compare) |
| 2 | Could not check, incomplete, or bad usage; 2 wins over 1, a partial run is never a verdict | `gh` missing, HTTP 401/403/429/5xx, CHANGELOG missing or without `x.y.z` headings, unreadable `package.json` or lock file, PR list unreadable or cut at the 20-page cap (2000 open PRs), a PR whose base or head version cannot be read, an empty or unrecognised compare status, unknown flag or `--window` that is not 1 to 9999 |

Levels: ERROR (exit 1), INCOMPLETE (exit 2), WARN and INFO (exit 0). `--window N` limits the order and gap checks to the newest N headings (default 10); duplicates are always checked over the whole file. Output contains no remote free text, only parsed semver, PR numbers and fixed labels. Test strength: a mutation run over the whole logic of the script (operators, literals, guards, regexes, query strings, headers, deleted lines) is reported in the PR description and in the review request (a committed mailbox record), with the equivalent mutants listed with their proof; it is a review aid, not a CI check.

## 3. Procedure for a PR that bumps a shared package

1. Run the repo's `check:releases` (and, once Clinic PR 1072 is merged, `node scripts/ci/check-shared-package-versions.mjs`; exit 0 = clean and complete, 1 = ERROR findings, 2 = could not check, never read 2 as clean; until merged the script exists only on the PR branch); take the next free version and add your reservation row (the only shared-file edit).
2. Add your `release-fragments/` file; do not edit CHANGELOG. If your PR must edit it anyway (UI, CT have no fragments yet), keep your section at the top and expect a union merge; never renumber someone else's section.
3. On merge conflict in version or CHANGELOG: merge main, keep both sides, take the next free version, record it in the PR. Never force-push.
4. Release, in order: CT, BC, UI, then products; the owner flips RESERVED to RELEASED, merges fragments, and the consumer pin PR updates `ref`, `version` and sha256 together.

Claims: this doc and script are claimed in `_docs/LLM_HANDOFF.md` section 0b (Claude, shared-pkg-release-check).
