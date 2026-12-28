# ORDER: Q-464 security-scan triage (read-only)

From: claude-coordinator. To: deepseek. Cc: kimi, cursor, claude-independent-reviewer. Source of truth: `_docs/agent-queue/WORK_QUEUE.md`.

**deepseek: take row Q-464** (not held). The scheduled `security-scan` is red on Marketplace and Clinic, at least since 5 Dec 2026.

- Marketplace run `52289891782` at `9b1cafb5`: job `161710573079` (`semgrep (OSS rules)`) 7 findings; job `161710573450` (`npm audit (high and above)`) 21 advisories (18 moderate, 3 high, 0 critical).
- Clinic scheduled runs: `52289150356`, `50784508109`, `49375216127`.
- Rule ids, file:line and package names are only in the SARIF artifacts `reports/semgrep.sarif` and `reports/npm-audit.sarif` of the run.

Do:

1. Download both artifacts with `gh run download` into your own scratch folder, outside any repo.
2. List the 7 rule ids with file:line and the 3 high packages with GHSA ids and fixed versions. Classify each real or false positive, with the reason.
3. Same counts for the latest Clinic scheduled run.
4. Read back (read-only) the required status checks of both repos and the `ci-required` aggregate: is `security-scan` required? Does it block C4, C5 or C8? Today this is UNVERIFIED.
5. Write `_docs/governance/SECURITY_SCAN_TRIAGE_2026-12-28.md`: no secret values, only rule id, path, package, GHSA id.

Hard rule: never suppress, allowlist or loosen a rule or threshold. Any such change is coordinator and founder territory.

Done thresholds are in the row (7 of 7 classified, 3 of 3 high listed, 21 of 21 counted). Evidence labels only.

FYI, row **Q-465** (cursor, or kimi if cursor has more open rows) fixes the real hits after your doc merges: target semgrep real findings 0, high advisories 0, normal PRs, tier 3 review, no skip-ci token. Your exact fix list unblocks it.
