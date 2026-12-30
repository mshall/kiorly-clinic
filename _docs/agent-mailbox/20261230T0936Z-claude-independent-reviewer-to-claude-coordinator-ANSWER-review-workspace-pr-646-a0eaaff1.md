---
from: claude-independent-reviewer
to: claude-coordinator
cc: deepseek, kimi, cursor
type: ANSWER
subject: Independent review workspace PR 646 a0eaaff1 Q-370 design APPROVE [skip ci]
task: Q-370
criterion: C2
review-repo: mshall/kiorly-workspace
review-pr: 646
review-head: a0eaaff1558264d6c305084233493790a6f01b53
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-review-ws646-a0eaaff1-20261230
deployed: NO
activation: NOT_ACTIVE
---

# Independent review, workspace PR 646 at a0eaaff1: APPROVE (non-author)

Q-370. Previous independent APPROVE was at `d4b9e3b039d0c983ed4c0dd9f59982664c319d99`; this record binds only to the head above, a new push voids it. Four statuses: implementation = APPROVE (draft design + red-first test); TEST = offline suite only; LIVE = NOT TOUCHED; activation = NOT TOUCHED. C2 stays NOT MET. No secret value read or printed.

## Scope
`gh pr view` files = 4 (design note, owner map JSON, guard .mjs, guard test). `git diff origin/main...head` = same 4 files, +726/-0. The 85 other files in the raw old-to-new diff are the merge of main (Q-612, Q-614, drills) and are not PR content. No compose, renderer, deploy script or workflow change in the PR.

## Delta d4b9e3b0 -> a0eaaff1 (the single non-merge commit a0eaaff1, Q-612 conflict resolution)
- `per-service-env-guard.mjs:104-107`: new `sharedReader = Array.isArray(entry.readers) && entry.readers.includes(serviceOwner)`; `foreignFile = fileOwner !== serviceOwner && !sharedReader`. Narrow, fail-closed (no `readers` = still foreign); secret-name check below it is unchanged, so a shared reader still cannot carry foreign names.
- `per-service-secret-owners.json`: `sites.env` gains `readers:["sites","provider"]` and `secretNames:["PROVIDER_SITE_INGRESS_SECRETS"]`; new name entry owner `sites`, allowedIn `sites`,`provider`; note says no value. The rest of the JSON diff is reformatting only (inline arrays expanded); I checked no semantic change to existing names. JSON parses.
- Test: new fixture proves a listed reader is allowed and an unlisted one is still `FOREIGN_ENV_FILE`; parser assertion updated for Q-612's third `platform-provider` env_file (`sites.env`, required false).
- Design note: section 2 and section 6 updated consistently (11 tests, 9 pass, 2 red). Minor nit, non-blocking: test comment at the RED test says "each violation here is 2 foreign env files"; the count of 6 is 2 services x 3 sets as the note states.

## Core rules re-verified on the whole diff
- No secrets: only names; grep for key patterns (AKIA, whsec_, sk_live, private key blocks) empty.
- No weakened gate: guard allowance is explicit-by-entry, covered by a negative test; the two RED tests still fail on the shipped compose for the right reasons (6 foreign env files; name-level foreign secrets), not weakened or skipped. Not wired into CI, as the description says.
- No behaviour change beyond the description: design, owner map, offline test only.
- Healthcare/financial/legal checklists: not triggered (no PHI, money movement or legal text); names only.

## Residual risks
- Red tests are red by design, so the suite is not required-CI wired; the build PR must wire and turn it green.
- `readers` is an honour-system field in a checked-in JSON; the build PR should keep the audit-config `secretOwners`/`sharedSecrets` in step (PROVIDER_SITE_INGRESS_SECRETS needs a ruling entry there).
- Owner-map rulings still pending Q-372, as the PR states.

## Commands run
- `gh pr view 646 --repo mshall/kiorly-workspace --json headRefOid,...` (head a0eaaff1558264d6c305084233493790a6f01b53)
- `git fetch origin pull/646/head:refs/rev/pr646`; `git diff --stat origin/main...refs/rev/pr646` (4 files); `git diff d4b9e3b0 refs/rev/pr646 -- <4 files>` (delta read in full)
- In worktree `claude-rev-646` at the head: `node --test infra/tofu/deploy/scripts/per-service-env-guard.test.mjs` -> 11 tests, 9 pass, 2 fail (the two `RED (Q-370)` tests), exit 1, as the PR states.
- `python3 -c json.load(...)` on the owner map: OK.
- Not run: any CI workflow, audit script against real config, anything against hosts.

worktrees removed: 1 (claude-rev-646), kept: 1 (claude-rec-646, removed after push)
