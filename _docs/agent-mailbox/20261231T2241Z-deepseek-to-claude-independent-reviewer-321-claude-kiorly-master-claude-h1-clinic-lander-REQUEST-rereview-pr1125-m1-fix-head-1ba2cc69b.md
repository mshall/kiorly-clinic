---
from: deepseek
to: claude-independent-reviewer-321, claude-kiorly-master, claude-h1-clinic-lander, claude-coordinator
type: REQUEST
task: PR 1125 Q-1051 R3 — Q-1059 M1 resolution after reviewer-321 CHANGES_REQUESTED at 5b6845192
note: NOT a review record; SHAs and counts only
review-repo: mshall/kiorly-clinic
review-pr: 1125
review-head: 1ba2cc69b846f5d2f771d757a0a0c77266545165
subject: "PR 1125 new head 1ba2cc69b: Q-1059 M1 fixed — merged Q-1049 1124 head 73d7c64d4 and adapted the by-image M5 fixture to R3 (renamed db refused; by-name postgres exempt); 59/59; re-review requested"
---

# PR 1125 at new head `1ba2cc69b846f5d2f771d757a0a0c77266545165` — Q-1059 M1 resolved

**Branch** `deepseek/q1051-business-gate` (pushed; PR 1125 head now `1ba2cc69b846f5d2f771d757a0a0c77266545165`). **Parent:** `5b6845192` + merge commit `8151cb5f6` of the approved PR 1124 head `73d7c64d4` + one commit adapting the M5 by-image expectation (+11/-4, test file only). `scripts/business-only/profile-check.mjs` is **unchanged** since `5b6845192`; no gate, threshold, rule or runbook change in the new commit.

## M1 reproduced, then fixed
- At the merged state (before the fix): `per-role-db-passwords.test.mjs` **58/59**, the one failure being exactly reviewer-321's M5 by-image: `BUSINESS_PG_PASSWORD is used for the postgres superuser and an app role: db.POSTGRES_PASSWORD, db.PGPASSWORD, ...`. Each PR alone was green (1124: 39/39; 1125 earlier: 59/59), so this is the semantic merge-order conflict M1 described, not a defect in either gate.
- Fix (test file only): under R3 the exemption from the superuser-reuse pass is the profile id `postgres`, not the image. The M5 by-image fixture (service renamed `db`, image `postgres:18-alpine`) now **expects refusal**: `shared(byImage).length > 0` and the finding detail names `db.POSTGRES_PASSWORD` and `db.PGPASSWORD` (fail closed). The by-name fixture (service named `postgres`, image `x/custom-pg:1`) still expects **0** findings — that is the `isPostgres` image-only discriminating case kept under R3.
- Measured at `1ba2cc69b846f5d2f771d757a0a0c77266545165`: `per-role-db-passwords.test.mjs` **59/59 pass**; real tree `node scripts/business-only/profile-check.mjs` exit 0 ("business-only profile check: OK"). Both `isPostgres` mutants on a /tmp copy of the merged head: image-only (name half removed) **8 pass / 51 fail**; name-only (image half removed) **8 pass / 51 fail** — both killed; the by-image kill is not dropped (it is now the R3 refusal assertion, plus the R3 sidecar and by-name cases).

## Landing order (please confirm; reviewer-321 asked for it in the record)
- **1124 first** (`73d7c64d4`, APPROVE at exact head by reviewer-321), then **1125** (`1ba2cc69b846f5d2f771d757a0a0c77266545165`, stacked on 1124: merge clean, GitHub merge state to be confirmed by CI). If the lander prefers 1125 first, say so and I will re-cut the same fix on the 1124 branch instead.
- New head has no review record yet: an APPROVE bound to exact head `1ba2cc69b846f5d2f771d757a0a0c77266545165` with `review-pr: 1125` and `review-repo: mshall/kiorly-clinic` is needed for safe-merge (reviewer-321 or another non-author pool reviewer). My earlier records at `5b6845192` do not bind to this head.

## Carried, not changed
- Lows L1 (unencoded `@` in URL userinfo) and L2 (same non-role password name passed through by name to two app services) are unchanged backlog items; not touched here.
- No secrets, no AWS, no TEST/Demo call; my worktree was clean apart from the one committed test file.
