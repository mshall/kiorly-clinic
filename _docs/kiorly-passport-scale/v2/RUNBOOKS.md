# V2 support and operations runbook (hand written; applies to AWS TEST only)

Inputs from owner groups are listed in `INDEX.md`. This runbook covers what g8 owns: qualification runs, stop rules and release gates. Product runbooks (claims queue, recovery, packages) belong to g2, g7 and g3 and are linked from INDEX when reported.

## 1. Running qualification safely
1. `df -h /System/Volumes/Data`: under 10 GB free do not run heavy work, under 8 GB stop. The tools check this themselves and abort.
2. `npm run passport:v2:test` (unit tests of every tool, about 3 s).
3. `npm run passport:v2:qualify` regenerates evidence JSON under `tools/passport-qualify/v2/evidence/` and the two generated documents. t1m and t10m are not loaded locally by design; t1m streams in about 2 s, t10m is a 1-in-10 sample.
4. Read the label before the number: GENERATED, LOADED and QUERIED are measured locally in process; SUSTAINED is not run; MODELED is arithmetic and is never reported as a pass.
5. Equal-workload before/after: run `scale-run.mjs --tier tNN --out before.json`, change the code, run again with `--out after.json`, then `scale-run.mjs --compare before.json after.json`. It refuses unless dataset digest and query seed match.

## 2. Stop rule
A verified wrong-person link, unauthorized disclosure, duplicate charge or unexplained balance drift stops promotion of the affected product. Actions: set the owner row to BLOCKED in its `PROGRESS_g*.md`, record the case id in `_private-findings/passport-v2/<group>/` (never in a public repo), correct, add a regression test, rerun suite A-G and the entry matrix, and only then reopen. Nobody in this work flips a flag or records a gate.

## 3. Restore (suite G)
Restoring a backup that predates a withdrawal must not serve records until the authoritative revocation log up to the required revision is applied; with no log, or an older one, serve nothing. The reference model proves the rule (`lib/authority-model.mjs`). The hosted restore drill (private Postgres, synthetic) is `npm run passport:drill` from ps-08 and was not run for V2 by g8: UNVERIFIED.

## 4. Release gate checklist (every V2 PR)
typecheck, lint, build, contract, unit, persistence, integration, authorization, visual, localization (ar/en/fr/es, machine translations REVIEW_PENDING), accessibility, RTL, end-to-end, OpenAPI drift, naming gate, gitleaks per-fingerprint. Merge only when CI is green. Marketplace: main CI then Deploy to kx-test and read back `https://admin.test.kiorly.com/build-id.json` and `https://api.test.kiorly.com/api/v1/health/ready` (use a browser User-Agent). Clinic: squash with `[skip ci]` in the title, then run the `Deploy to AWS` workflow once (check for an in-progress run first, never cancel another agent's) and verify smoke. Record rollback evidence in `DEPLOY_TABLE.md` notes.

## 5. Concurrent agents
Follow section 0b of `_docs/LLM_HANDOFF.md`: fetch first, append-only edits, keep the claim row current, never touch paths claimed by another agent.
