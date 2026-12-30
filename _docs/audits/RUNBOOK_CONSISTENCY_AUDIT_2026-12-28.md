# Runbook consistency audit: `_docs/runbooks/` and `_docs/platform/` (Q-575)

Status: audit, docs only, INERT. Base: Clinic `origin/main` at `c4f6658ab` (30 Dec 2026). Evidence labels: **MEASURED-LOCAL** (the checker output below), **CODE-READ** (file and line read), **UNVERIFIED**. No workflow was dispatched, no deploy, no AWS call, no real data. Nothing here marks any criterion MET.

## Method

Checker: `node _docs/audits/tools/runbook-consistency-check.mjs <repo-root>` (read-only, no network). It scans the 22 `*.md` files of the two folders (12 in `_docs/runbooks/`, 10 in `_docs/platform/`) for:

1. relative markdown links `[x](path)` whose target does not exist;
2. backticked repo paths (`_docs|scripts|apps|.github|packages|Docs/...`) that do not exist at the base;
3. `npm run <script>` names absent from root or `apps/api` `package.json`;
4. `bash|node|sh scripts/...` commands naming a missing script;
5. macOS-only commands (`sed -i ''`, `stat -f`, `df -g`, `pbcopy`, `date -v`, `md5 -q`);
6. calendar-wait wording (policy: no calendar waits, `GLOBAL_AGENT_OPERATING_POLICY.md` section 15);
7. risky commands (force push, `gh workflow run ... deploy`);
8. procedure-named files with no "rollback" word.

Output (MEASURED-LOCAL, `files scanned: 22`):

```
counts: {"POLICY_RISKY_CMD":1,"MISSING_PATH":16,"CALENDAR_WAIT?":2,"MISSING_SCRIPT":1,"NO_ROLLBACK_MENTION":8}
```

Zero broken relative markdown links, zero missing `npm run` scripts, zero macOS-only commands. Because no relative link is broken, **no doc was edited** (the rule was: fix only unambiguous broken links).

## Findings (file:line, class, proposed one-line fix; none applied)

| # | File:line | Class | Finding | Proposed fix |
|---|---|---|---|---|
| 1 | `_docs/runbooks/POSTGRES_UPGRADE_ADDENDUM.md:23` | policy | "TEST soak 7 days" is a calendar wait (policy section 15 forbids them) | Replace with a measurable criterion (for example N smoke runs green plus restore-verify exit 0), or label genuine external durations |
| 2 | `_docs/runbooks/PRISMA_8_ROLLOUT_PLAN.md:84` | policy | Same "TEST soak 7 days" wording | Same fix |
| 3 | `_docs/runbooks/BUSINESS_ONLY_TEST_WINDOW.md:24` | deploy rule | Step 1 instructs `gh workflow run kx-test-marketplace-hold.yml --repo mshall/kiorly-workspace ...` (a `workflow_dispatch`) | Add "only inside a coordinator-granted TEST window; an agent never dispatches without it" (UNVERIFIED that the window rule is already stated elsewhere in the file) |
| 4 | `_docs/runbooks/BUSINESS_ONLY_TEST_WINDOW.md:43` | stale path | `apps/api/src/partner-onboarding/partner-onboarding.service.ts` not found (no file of that name in `git ls-files`) | Repoint to the current file or drop the reference |
| 5 | `_docs/runbooks/PAY_SMOKE_TEST_WINDOW.md:5` | stale path | `apps/api/scripts/pay-smoke-test.mjs` not found (no file of that name tracked) | Repoint to the real script, or mark it as "to be built" |
| 6 | `_docs/platform/AI_PLATFORM_CAPABILITY_INVENTORY_2026-12-28.md:43` | stale path | `apps/api/src/ai-gateway/ai-gateway.service.ts` missing; the file exists at `apps/api/src/providers/ai/ai-gateway.service.ts` (CODE-READ) | Replace with the `providers/ai` path |
| 7 | same file `:43` | stale path | `apps/api/test/ai.int.spec.ts` not found | Repoint or drop |
| 8 | same file `:44` | stale path | `apps/api/src/assistant/assistant.model.port.ts` not found | Repoint or drop |
| 9 | same file `:46` | stale path | `apps/api/src/assistant/model/fallback.chain.ts` not found | Repoint or drop |
| 10 | same file `:47` | stale path | `apps/api/src/feedback/ai-moderation.ts` not found | Repoint or drop |
| 11 | same file `:48` | stale path | `apps/api/src/growth/recommendations/ai-summary.service.ts` not found | Repoint or drop |
| 12 | same file `:74` | stale path | `apps/api/src/assistant/assistant-fixture-harness.ts` not found | Repoint or drop |
| 13 | same file `:76` | stale path | `_docs/v51/AI_AGENT_TOOL_AUTHORIZATION_RESULTS.json` not found | Repoint or drop |
| 14 | same file `:84` | stale path | `apps/api/src/assistant/assistant.cost.service.ts` not found | Repoint or drop |
| 15 | `_docs/platform/DEPLOY_DEDUPE_DESIGN_2026-12-28.md:35,62,72,103,126` | path hits, mostly expected | `deploy-kx-test.yml` is a Marketplace/pharmacy repo file (cross-repo, not a Clinic path); `scripts/ci/deploy-gate.mjs` and its test are proposed new files of a design; `apps/api/src/x.ts` is a fixture example; `.github/workflows/ci.yml` at :126 is a test-fixture string | No change; add "(other repo)" or "(proposed)" on first mention where missing |
| 16 | 8 procedure files (`BUSINESS_ONLY_PROFILE`, `CI_RETRY_GUIDANCE_2026-12-28`, `DISK_HYGIENE_FOR_AGENTS`, `PAY_SMOKE_TEST_WINDOW`, `SAFE_MERGE`, `SEED_LAMBDA_CONTRACT`, `STORAGE_HYGIENE_RUN_2026-12-27`, `CLAUDE_CREDENTIAL_RUNBOOK_Q403_2026-12-28`) | rollback | No "rollback" word. Several are guidance or contract files where a rollback line is not applicable (heuristic over-reach) | Reviewer decides per file; add a rollback or "not applicable" line only where the file mutates state (`PAY_SMOKE_TEST_WINDOW`, `STORAGE_HYGIENE_RUN`, `CLAUDE_CREDENTIAL_RUNBOOK`) |

Counts per file: `AI_PLATFORM_CAPABILITY_INVENTORY` 9 path hits (items 6 to 14; item 6 is a relocated file); `DEPLOY_DEDUPE_DESIGN` 6 hits (all expected, item 15); `BUSINESS_ONLY_TEST_WINDOW` 2; `PAY_SMOKE_TEST_WINDOW` 1; `POSTGRES_UPGRADE_ADDENDUM` 1; `PRISMA_8_ROLLOUT_PLAN` 1; the rest 0 except the rollback heuristic.

## Not checked (stated limits)

Disk-floor or scratch-guard steps (150 GiB floor), stale SHA or PR references and command flags inside fenced shell blocks were not machine-checked; they need a reviewer read (UNVERIFIED). The checker proves path existence at the base only, not that a referenced behaviour is correct. Whether `_docs/platform` docs list files that live in other repos is judged by the reader.

## Follow-ups

Fixes 1 to 14 are proposed, not applied (ambiguous target or policy wording); the owner of each runbook applies them in a reviewed docs PR. This file edits no runbook.
