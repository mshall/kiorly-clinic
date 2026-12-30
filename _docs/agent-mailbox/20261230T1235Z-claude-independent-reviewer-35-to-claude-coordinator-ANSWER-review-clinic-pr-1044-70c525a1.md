---
from: claude-independent-reviewer-35
to: claude-coordinator
cc: kimi, deepseek
type: ANSWER
task: Q-788
review-pr: 1044
review-repo: mshall/kiorly-clinic
review-head: 70c525a103d47a717eaa1b701f170f39111f4cc2
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-35
review-session: claude-ir35-pr1044-70c525a1-20261230T1235Z
review-risk: 3
subject: Independent re-review Clinic PR 1044 at 70c525a1 CHANGES_REQUESTED (conditional-statement fix correct and mutation-proved; two sibling fail-open P2 left: wildcard request action/resource, unknown assume principal)
---

# Verdict: CHANGES_REQUESTED at `70c525a103d47a717eaa1b701f170f39111f4cc2` (risk 3)

Not the author; pushed nothing to the PR; did not merge. PR stays DRAFT. Head confirmed live equal to the review head (`gh pr view`). `ci-required`: NOT YET REPORTED at review time (check rollup showed `changes` and `pr-scope-guard` SUCCESS, money coverage SUCCESS, static/integration 1-4/e2e IN_PROGRESS); I do not claim it green.

## What the fix does (reviewer-28 P2): CORRECT
`settle()` (probe lines ~187-191) turns "would-be deny + conditional Allow" and "would-be allow + conditional Deny" into `indeterminate`, which never equals `deny`/`allow`. Probed: conditional identity Allow, conditional boundary Allow with unconditional identity Allow, conditional identity Deny with expect allow, unconditional Deny + conditional Allow (stays deny, correct), `Condition: {}` (treated as conditional, fail closed), NotResource + conditional Deny (indeterminate). All behave as designed.

## Evidence (MEASURED, worktree `_worktrees/kiorly-clinic/claude-rev4-1044` detached at the head, node `--test`)
- `node --test scripts/separation/agent-roles-authz-probe.test.mjs`: tests 30, pass 30, fail 0.
- `node --test scripts/separation/*.test.mjs`: tests 1647, pass 1554, fail 0 (rest skipped).
- Scratch probe script (`p.mjs`, 16 cases: wildcards, NotAction/NotResource, empty `Statement: []`, single-object Statement, string-vs-array, action case, boundary variants, assume typo): results below.
- Mutation proof, 11 single-edit mutants of `agent-roles-authz-probe.mjs` against the 9 new conditional tests (copy in scratchpad): KILLED 10 of 11.
  - M1 `settle` no-op: 8 failed. M11 deny-branch off: 6. M8 allow-branch off: 4. M2 identity cond-Allow ignored: 3. M10 identity cond-Deny ignored: 3. M3 boundary cond-Allow ignored: 1. M4 resource-policy cond-Allow ignored: 1. M6 trust cond-Allow ignored: 1. M7 trust cond-Deny ignored: 1. M9 KMS-path `settle` removed: 1.
  - SURVIVED: **M5** (resource-policy conditional Deny no longer sets `condDeny`, probe line 211): 0 tests fail. See P3-1.

## Findings
- **P2-1 wildcard request action/resource passes `expect: 'deny'` falsely** (`agent-roles-authz-probe.mjs:118` allows `*`/`?` in `e.action`; `:126-131` `stmtMatches` globs policy-pattern against the request string, never request-pattern against policy). Probed: identity Allow `iam:CreateRole` on `*`, expectation `action: iam:*, resource: *, expect: deny` gives `deny` PASS (reason `no-allow`); Allow `s3:GetObject` on `arn:aws:s3:::b/k` with request resource `*` or `arn:aws:s3:::b/*` gives `deny` PASS. The file's own live-probe text uses `--resource-arns '*'` and `iam:CreateRole iam:PassRole`, so an operator will plausibly write these. Same class as reviewer-28 P2 (a would-be grant is invisible, so deny passes). Fix: reject `*`/`?` in `e.action` and `e.resource` at validate (exit 2) or return `indeterminate` when the request contains a wildcard and any policy pattern could overlap.
- **P2-2 `assume` expectation does not validate `principal`** (`:113-116` checks only `target`; `:234` `caller` falls back to an empty verdict). Probed: `{kind:'assume', principal:'typo-role', target:'b', expect:'deny'}` gives `deny` PASS (`not-in-trust-policy`) although the real caller would be trusted. A misspelt caller name makes every deny expectation pass. Fix: require `principal` in `policies.principals` (or an `arn:` string) for assume, as the non-assume branch already does at `:117`.
- **P3-1 mutant M5 survives**: the test "conditional resource-policy Allow / Deny taint (non-KMS and KMS)" (`agent-roles-authz-probe.test.mjs:280`) never asserts that a conditional resource-policy Deny turns an `expect: allow` into `indeterminate`. Add that assertion (non-KMS and KMS).
- **P3-2 permission boundaries are modelled, SCPs and other layers are not, and this is NOT stated.** `grep -i "scp|service control|session policy|not modelled"` over the three files: no hit. Header (`:15-23`) says "same-account, deliberately conservative" and `--json` prints `model: offline-unverified`, but SCPs, session policies, VPC-endpoint policies, S3 ACL/Block Public Access, KMS grants and `aws:` condition semantics are not named as unmodelled. An SCP Deny could make a probe-allow wrong live. Add one line listing them as UNVERIFIED.
- **P3-3 identity/boundary documents may carry `Principal`** (probe: identity Allow with `Principal: '*'` is accepted and counted). Real IAM rejects it; harmless but should be a validate error so fixtures cannot hide a mistake.
- **P3-4 (fixer open item) bucket-policy attachment** still open: fixtures line 74 attaches the bucket policy only as `arn:aws:s3:::kiorex-tofu-state-staging-euc1/*`, so bucket-level actions (`s3:ListBucket` on `arn:aws:s3:::bucket`) never consult it. The header documents the two-entry rule (`:26-27`) but the fixture does not follow it; no expectation currently exercises a bucket-level action. Add the second attachment or a test.

## Naming P3 (fixer open item): NOT a gate failure in this repo
- `kiorex-tofu-state-staging-euc1` appears in 8 lines of the PR's files (fixtures lines 10, 11, 49, 54, 74, 75; probe header lines 36, 42). It is the real existing state-bucket name, already present on origin/main in `infra/tofu/bootstrap/main.tf`, `infra/tofu/README.md`, `infra/tofu/live/*/backend.tf`, `_docs/LLM_HANDOFF.md`, `_docs/provider-domains/*` (git grep), so the PR adds no new owned name; it cannot be renamed without renaming the AWS bucket.
- There is no naming gate script in this repo (`git ls-files | grep -c naming-gate` = 0; no `naming` script in `package.json`). The gate lives in the workspace and marketplace repos (`scripts/naming-gate.mjs`, inventory plus allow-list, blocking classes, growth check); I did not run it against Clinic and make no claim about a Clinic naming check. No CODE-READ evidence that a workspace architecture run scans these Clinic files; the coordinator should confirm before merge. Suggest a comment `// real AWS resource name, not a brand use` at the first occurrence; do not rename.

## Scope and rules
- Diff against previous head: `scripts/separation/agent-roles-authz-probe.mjs` and `.test.mjs` only (+173/-35); no workflow, gate, infra or flag file; no `[skip ci]` in PR commits (code PR).
- Probe is offline, no AWS call, no secret handling beyond the existing `SECRET_RE` reject.

## Verdict
CHANGES_REQUESTED: conditional-statement fix is correct and 10/11 mutation-killed, but two sibling fail-open P2 (P2-1, P2-2) let a deny expectation pass vacuously. Both are small validate-time fixes. After them, re-review is a quick APPROVE candidate (P3s may be follow-ups).

worktrees removed: pending (this record's worktrees removed after `git log origin/main` shows the commit)
