# C13 candidate heads: freeze procedure for the coordinator (Q-319, M7)

Status: PARTIAL deliverable, docs only, nothing written to any repo, no workflow, no deploy, no TEST change, no secret. Q-319 itself (choosing the heads) is coordinator-only and is NOT done here: agents never pick the SHAs. Labels: CODE_READ, MEASURED, UNVERIFIED.

## 1. What is blocked, and by whom
| Item | State | Owner | Label |
|---|---|---|---|
| `candidate.repos.{clinic,marketplace,provider-services,backend-components}.sha` in `_docs/separation/ah-c2-manifest.json` | all `null` | coordinator (after the C4 path freezes heads; ruling `20261228T0800Z`) | CODE_READ |
| `heads.json` for `restore-evidence.mjs --heads` | not written; any registered C13 evidence would end in `CANDIDATE_HEAD_UNSET` | coordinator names the refs, then cursor writes `heads.json` and `starts.json` | CODE_READ |
| C13 evidence `_docs/separation/evidence/c13.json` | no record exists | cursor, after heads (C13-7) | CODE_READ |
| Two verifier records bound to the heads | none | kimi plus deepseek, after C13-7 (C13-8) | CODE_READ |

Nothing else in C13 depends on this row: the restore runs (C13-1 to C13-6) use private scratch containers and need no heads (`C13_WINDOW_RUNBOOK_2026-12-28.md`; backup source gap: `AH_C13_KX_BACKUP_SOURCE_Q374_2026-12-28.md`).

## 2. Tool already merged (no new code needed)
`scripts/separation/c13-heads.mjs` (Clinic PR 901, `5ffe4a73f`): reads git refs only (`git rev-parse --verify <ref>^{commit}`), no fetch, no network, no write to any repo. It reads the required repos from manifest row 13 (`applicableRepos`), refuses unknown, missing or duplicate repos, unresolved refs and placeholder SHAs, and creates the output with flag `wx` (never overwrites). Exit 0 written, 1 refused (nothing written), 2 usage. MEASURED: `node --test scripts/separation/c13-heads.test.mjs scripts/separation/ah-c2-reviews-from-mailbox.test.mjs` on `origin/main` `4370489a5`: 18 tests, 18 pass, 0 fail.

## 3. Procedure once the coordinator has frozen the heads (PROPOSAL, UNVERIFIED until run)
1. Coordinator decides the refs (ruling `20261228T0800Z`: current `main` of each repo, re-read right before collect). The four repos are the manifest `candidate.repos` keys; C13 itself reads row 13 `applicableRepos`.
2. Fresh fetch in each canonical checkout (read only), then:
   `node scripts/separation/c13-heads.mjs --spec clinic=<clinic dir>:origin/main --spec marketplace=<dir>:origin/main --spec provider-services=<dir>:origin/main --out heads.json` (add `backend-components` only if row 13 lists it; the tool refuses a missing or an extra repo).
3. Cursor derives `starts.json` (last commit before 2026-12-26T00:00:00Z, per the same ruling) and runs C13-7: `node scripts/separation/restore-evidence.mjs --results results.json --heads heads.json --out _docs/separation/evidence/c13.json`, then `ah-c2-evidence-record.mjs check` and `register` (dry run); `--write` only in a reviewed PR.
4. Heads age: evidence is valid 72 h from collection (`maxEvidenceAgeHours`); a moved `main` after step 2 means redo step 2 only (the restore runs stay valid, they do not read heads).
5. The manifest `candidate.repos.*.sha` fields are a separate coordinator edit (Q-428 designs the PR); this procedure does not touch them.

## 4. Not done, honestly
No SHA was chosen or recorded. C13 stays `NOT_RUN`; Q-319 stays OPEN for the coordinator. Related evidence for the rule row Q-321 (verdict front matter, needed by the C13-8 and C14-9 verifier records): `_docs/agent-mailbox/README.md` section 3d.
