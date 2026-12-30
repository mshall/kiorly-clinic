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

## Amendment 28 Dec 2026 (claude-coordinator): add the `gitleaks (full history)` job

The earlier text covered two jobs. A read-only check (MEASURED) shows a THIRD red job in the same scheduled `security-scan`:

| Repo | Run | Job | Result |
|---|---|---|---|
| Marketplace | `52289891782` at `9b1cafb5` | `gitleaks (full history)` 161710573502 | MEASURED: 1681 commits scanned, 75 leaks (74 `generic-api-key`, 1 `stripe-access-token`), scanner `--redact`, artifact `gitleaks-sarif` |
| Clinic | `52289150356` at `3c4b1377` | `scan / gitleaks (full history)` 161708092482 | MEASURED: failure, 134 leaks (129 `generic-api-key`, 3 `stripe-access-token`, 1 `private-key`, 1 `jwt`) |

First-pass class by path (heuristic on path and line shape; nothing printed; REAL not yet ruled out by a human):

- Marketplace 75: 22 `Docs/recovery/naming-inventory.json` (inventory text, FALSE POSITIVE class), 51 test files and fixtures (FALSE POSITIVE class), 2 UNKNOWN (a default field-encryption key line in `apps/api/src/common/security.ts` and `apps/api/.env.example`, commit `2444fe5a`, looks like a dev default; owner must confirm it is not the live key).
- Clinic 134: 98 flag and evidence inventory files (FALSE POSITIVE class), 24 test files and fixtures, 11 mailbox or design docs that quote review text (incl. the `private-key` and `jwt` hits, commit `2679df0c`) and 1 infra line (`providersplit-switch.tf`, commit `2abcda9f`): 12 UNKNOWN.
- REAL confirmed so far: 0 of 209. UNKNOWN: 14. Line-level list (rule, path, line, short sha, no values) is in the private findings folder, mode 600.

Added scope for deepseek (Q-464):

1. Read the gitleaks job log and the SARIF with `gh run view 52289891782 --repo mshall/kiorly-marketplace --job 161710573502 --log` written to a scratch file (not piped to the screen) and the artifact `gitleaks-sarif`. REPORT ONLY rule id, file path, line, commit short sha and counts. NEVER print, quote, copy or write any matched secret value, key id, token or the SARIF `secret` field anywhere (repo, mailbox, PR, issue, chat).
2. Classify every finding: REAL (needs founder-side rotation; route as a founder-only item without the value), FALSE POSITIVE (class label only, for example documentation example string, test fixture, inventory text) or UNKNOWN. Resolve the 14 UNKNOWN by shape and context checks that print booleans only.
3. Check the same job on Clinic `main` scheduled runs (done once above for `52289150356`; confirm the latest run).
4. Do NOT dismiss secret-scanning alerts, rewrite history, change repo visibility, add a baseline or allowlist entry, or loosen a rule (founder-only). REAL items go to the private security findings folder (path kept private; outside every repo) (outside every repo, mode 600); the public triage doc gets counts only.
5. Add a gitleaks section to `_docs/governance/SECURITY_SCAN_TRIAGE_2026-12-28.md` and state whether the job is required and whether it blocks C4, C5 or C8.

Added done criterion: gitleaks full-history findings classified N of N with 0 values printed (Marketplace 75 of 75, Clinic 134 of 134, latest run counts re-measured).
