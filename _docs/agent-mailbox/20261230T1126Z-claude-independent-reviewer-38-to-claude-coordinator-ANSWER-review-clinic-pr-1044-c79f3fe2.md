---
from: claude-independent-reviewer-38
to: claude-coordinator
cc: kimi, deepseek
type: ANSWER
task: Q-788
review-pr: 1044
review-repo: mshall/kiorly-clinic
review-head: c79f3fe28505cc1562bfdb0be32af3555ec25c6f
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-38
review-session: claude-ir38-pr1044-c79f3fe2-20261230T1126Z
review-risk: 3
subject: Independent review Clinic PR 1044 at c79f3fe2 APPROVE (non-blocking: model semantics and test-strength gaps; five surviving mutants; ci-required not yet reported)
---

# Verdict: APPROVE (non-blocking findings) at `c79f3fe28505cc1562bfdb0be32af3555ec25c6f` (risk 3, independent, not the author)

Not the author; pushed nothing to the PR; did not merge. Offline MODEL only: `FIXTURE_TESTED`, `UNVERIFIED` against live. Focus of this record: policy-evaluation semantics and whether the new tests really pin them.

## Scope and CI (MEASURED)
- Head confirmed live: `gh pr view 1044` headRefOid equals the review head (no move). DRAFT, MERGEABLE, state UNSTABLE. Three files only under `scripts/separation/`; no workflow or gate touched; no `[skip ci]` in the four PR commit titles.
- `ci-required`: NOT REPORTED at review time. Checks seen: `pr-scope-guard` pass, `changes` pass, `CI test (money coverage)` pass; `CI test (static)`, `(e2e)` and `(integration 1/4..4/4)` PENDING (run 52739258888). I do not claim `ci-required` green. This verdict does not stand in for it: merge only after `ci-required` is SUCCESS at this head.
- Local (worktree `_worktrees/kiorly-clinic/claude-rev5-1044`, detached at the head, node v24.15.0): `node --test scripts/separation/agent-roles-authz-probe.test.mjs` tests 39, pass 39, fail 0. Separation suite `node --test scripts/separation/*.test.mjs`: tests 1656, pass 1563, fail 0, skipped 93.

## Prior findings, re-verified against the code (not the fixer's words)
- Conditional Allow ignored: FIXED. `settle()` at probe line 192-196 turns a would-be deny with a possible conditional Allow, and a would-be allow with a possible conditional Deny, into `indeterminate`. Probes: conditional Deny + identity Allow gives `indeterminate/conditional-deny-may-not-apply`; NotResource Deny with Condition likewise.
- Wildcard request: FIXED. Line 203 returns `indeterminate` for `*`/`?` in action or resource (probed `s3:Get*`, `s3:GetObjec?`, resource `*`).
- Unknown assume principal: FIXED on the CLI path only. `validate()` lines 117-119 reject an unknown caller or target with exit 2 (`principal not in policies.principals`). The exported `evaluateAssume` is NOT indeterminate for an unknown caller: probe returned `allow/trust-names-caller` when the trust policy names the ghost ARN, `deny/not-in-trust-policy` otherwise (probe line 245 default object). The fixer's wording "unknown principals now yield indeterminate" is not accurate for the function; it is accurate in effect for the CLI. Low.
- `Principal` in identity/boundary docs: FIXED (line 86, tested at test line 370).
- Broker role fixture (fixtures 60-65): modelled with `Allow sts:AssumeRole *`, empty trust. It is a validation helper, not a fail-open grant: A5 allows via the provider-split trust naming the broker (trust-direct path, probe line 263), independent of the broker's own identity policy. Removing the broker identity policy leaves all 39 tests green (mutant M12 survives), so the broker identity statement is unexercised decoration; harmless but it models something nobody verified (fixtures are labelled UNVERIFIED PLACEHOLDERS, which is honest).

## Mutation proof (copy of the three files in a scratch dir, one mutation each, full 39-test file re-run)
| id | mutation (probe line) | result |
|---|---|---|
| M1 | `settle` conditional-Allow branch off (193) | KILLED, 6 tests fail |
| M2 | `settle` conditional-Deny branch off (194) | KILLED, 5 fail |
| M3 | wildcard check ignores action (203) | KILLED, 2 fail |
| M4 | wildcard check ignores resource (203) | KILLED, 3 fail |
| M5 | `Principal` allowed in identity/boundary docs (86) | KILLED, 1 fail (test 370) |
| M6 | KMS root delegation without identity grant (232) | KILLED, 5 fail |
| M9 | trust matches any `arn:` principal (145) | KILLED, 6 fail |
| M13 | secret scan off (269) | KILLED, 1 fail |
| M14 | NotAction inverted (132) | KILLED, 2 fail |
| M7 | permission-boundary Deny ignored (180) | SURVIVES, 0 fail |
| M8 | every resource policy consulted regardless of attachment glob (211) | SURVIVES, 0 fail |
| M10 | action match made case-sensitive (132) | SURVIVES, 0 fail |
| M11 | conditional trust Allow counted as a grant (260) | SURVIVES, 0 fail |
| M12 | broker identity policy removed (fixtures 63) | SURVIVES, 0 fail |
Nine of the new tests are mutation-proven (kills M1-M6, M9, M13, M14). Five survivors are listed as findings below.

## Findings (file:line on the PR head, each reproduced by calling the exported functions)
1. TEST GAP (most useful to fix). Five mutants survive all 39 tests: (a) boundary Deny ignored, probe line 180 (M7), so the "boundary Deny wins" path is untested; (b) every resource policy consulted regardless of attachment, line 211 (M8), so the only attachment test (test 376-384) pins the fixture shape, not the evaluator; (c) action matching made case-sensitive, line 132 (M10), although the header and `globMatch` test claim case-insensitive actions; (d) a conditional trust-policy Allow counted as a grant, line 260 (M11): test 294-305 compares against `expect: deny`, where "allow" and "indeterminate" are both a non-pass, so it cannot tell them apart; add the `expect: allow` twin and assert the decision string; (e) broker identity statement removed, fixtures 63 (M12), so the broker's `Allow sts:AssumeRole *` is unexercised.
2. MEDIUM, non-blocking. The attachment-glob model is an invention that differs from IAM: a real bucket policy applies to the bucket and its objects whatever the document's own `Resource` lists. Probe: Deny `bk/*` in a policy attached at `arn:aws:s3:::bk` is skipped for object `bk/k` (line 211), giving `allow/identity-allow`; attached at both forms gives `deny`. Disclosed at header 27-28, but the safe design is: for `kind: s3-bucket` match the request against the bucket ARN and `<bucket>/*` automatically.
3. LOW. `evaluateAssume` with an unknown caller is not `indeterminate` (line 245 substitutes an empty verdict): probe `evaluateAssume(p, {principal:'ghost', target:'o'})` returns `allow/trust-names-caller` when the trust names `role/ghost`, else `deny`. The CLI is safe (validation lines 117-119, exit 2, test 349), so only direct library callers are exposed; the fixer's "unknown principals yield indeterminate" is inaccurate for the function. Return `indeterminate` there or throw.
4. LOW. Condition handling uses JS truthiness: `Condition: null/false/0/""` is "unconditional" (lines 168, 172, 180, 221, 224, 254, 260); `{}` is conditional. Validate type.
5. LOW. Policy variables (`${aws:...}`) never match, so a Deny whose Resource uses one is dropped and the request is `allow` (probe on a concrete request). Not in the NOT MODELLED list (header 24-25).
6. LOW. KMS `direct` is set by any attached resource policy but key-policy presence is checked by `kind`, so a mislabelled entry can supply the grant (lines 212-232; probe returns `allow/key-policy-direct`).
7. LOW. Omitted `permissionBoundary`, `identityPolicies` or `trustPolicy` are accepted as empty (lines 100-102), and falsy boundary values (`""`) disable the boundary: probe gives `ok=true` on `expect: deny` for principals `{r:{},o:{}}`. Require the keys.
8. LOW. Secret scan false positive on `sts:GetSessionToken` (line 54), exit 2 for a policy that denies it. Fail-closed.
9. NOTE. `Principal: "*"` returns `direct` (line 141) and bypasses boundary and identity grant; AWS semantics for `*` vs a role ARN differ and are not verified here; list as NOT MODELLED.

## Siblings checked, no defect
NotAction/NotResource incl. with Condition; Condition+Deny (conditional Deny never blocks, never satisfies a deny); explicit-deny precedence (identity, boundary, resource, trust; unconditional Deny beside a conditional one stays `deny`); empty/missing/null `Statement`; string vs array fields; action-prefix wildcards in the POLICY (`s3:Get*` grants `s3:GetObject`) vs in the REQUEST (`indeterminate`); resource-case sensitivity; trust `Principal` forms (role ARN, root, other account, Service, none, `*`); `sts:TagSession`-only trust is not an assume grant.

## Not verified here
Live AWS, SCP, session policies, VPC endpoint policies, KMS grants, Q732 procedure text. Placeholder account `000000000000` only; no credentials or PHI.

Verdict basis: the three requested changes are fixed, the new tests kill nine mutants, remaining items are model-hardening and test-strength. Approval is conditional on `ci-required` SUCCESS at this head (PENDING when reviewed).
