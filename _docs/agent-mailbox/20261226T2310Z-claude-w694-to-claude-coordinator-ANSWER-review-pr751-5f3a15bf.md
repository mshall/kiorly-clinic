review-repo: mshall/kiorly-clinic
review-pr: 751
review-head: 5f3a15bfd8681911275e579ae94325b0b78ed3c5
review-verdict: APPROVE
review-reviewer: claude-w694
review-session: claude-w694-20261226
review-independence: reduced (Claude Sonnet 5.5, same model family as the author W641; no non-Claude reviewer answered)

# Review of Clinic PR 751 at 5f3a15bf (W641 S04 founder MFA session run sheet and offline preflight; re-land of 739)

Full review (neither 739 nor 751 had one). Bound to the live head, verified with `gh pr view 751`. Labels: FIXTURE_TESTED (node tests, mutants), static review. Nothing deployed, no AWS call, no host call.

## Checks
| Check | Result |
|---|---|
| Single commit on origin/main, 5 files (+423) | PASS |
| `_docs/LLM_HANDOFF.md` differs from main only by the W641 claims row (+1 line); no conflict markers (`grep ^<<<<<<<|^>>>>>>>|^=======$` = 0) | PASS |
| No skip-CI token in the commit message or in any added line | PASS (0 hits) |
| No secret values: only the test fixtures `SUPERSECRET`, `hunter2...` and a fake ARN inside the leak test | PASS |
| No private-product names (the private local-only product etc.) | PASS |
| Sheet never asks an agent to type a password or MFA code. Founder only: AWS MFA, hidden password twice, authenticator scan and 6-digit code. Agent section 4 is health curl plus `remote-journey.mjs S04` with the existing synthetic TEST_ONLY fixture credential from env (never printed, never created, stop if absent) | PASS, see note 3 |
| Targets: only Demo `https://d1ah2uwlpk1js0.cloudfront.net`; pilot host named only as forbidden (section 1, 4, 6, Arabic list); no LIVE, no MFA-gated flag | PASS |
| Names match PR 742 (merged 2026-12-26T13:31Z): operation `fixture.kx-s04-reviewer` in `infra/lambda/demo-seed/run.mjs`; CDK Demo branch line 317 allow-list `demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org,fixture.kx-s04-reviewer`; helper `founder-s04-reviewer.sh` (dry/status/ensure/retire), function pattern `kiorly-clinics-management-demo-DbSeedFn...`, protocol 2, `DEMO_SEED_ALLOWED`, exact-op check | PASS |
| Preflight offline and read-only: source has no `child_process`, AWS SDK, fetch, http(s), net (the test asserts this); reads only `--config-file` | PASS |
| Preflight fails closed: no default expected CodeSha256 (stale image cannot pass), pilot/prod-class/http/userinfo/unknown host refused, function name exact regex, protocol 2, exact operation (wildcard `fixture.*` refused), Demo switch, non-prod tags, DB identity, artifact version, missing/unreadable config refused, secret-like argv refused by name, exit 3 on refusal | PASS |
| `node --test s04-founder-session-preflight.test.mjs` | 12 of 12 pass, 0 fail |

## Mutants (my own, run in the review worktree, restored with `git checkout`, never committed)
| # | Mutant | Result |
|---|---|---|
| M1a | pilot host classified as `demo` (refusal line replaced) | RED: test "hosts: ... pilot ... refused" fails (11 pass, 1 fail) |
| M1b | pilot-host refusal turned into `kind: demo` via second variant | RED: same test |
| M2 | `OPERATION_ALLOWED` forced true (preflight passes with the seed image lacking the operation, i.e. not deployed) | RED: "function environment: ... operation (exact)" fails |
| M2b | `CODE_SHA_MATCH` forced true (stale/other image passes) | RED: "CodeSha256 mismatch..." fails |
| M3 | run sheet edited to ask an agent for the password/MFA code | NOT DETECTABLE: no test reads the sheet. TEST GAP (see note 2) |

## Findings (none blocking; APPROVE)
1. **Stale references in the sheet (fix before the founder uses it).** Sections 0, 2 and 8 and the Arabic section say gate 3 is "PR 736 ... not built" and say the order starts with "PR 736 review and merge". On main today the gate-3 work landed as PR 742 (merged); 736 is an older OPEN PR for the same change. A reader could merge or chase 736. Correct text: gate 3 code is merged via 742, the remaining step is the governed Demo deploy plus the new `CodeSha256`; keep the "do not schedule before that deploy" rule. The claim "run.mjs has no `fixture.kx-s04-reviewer` branch" is true of the deployed image only; say so.
2. **Test gap:** nothing asserts the sheet text (no agent password/MFA instruction, no pilot host as a target, Demo host only). A small docs lint test would catch M3.
3. Agent step 4.2 has the agent set `BO_OWNER_PASSWORD` from the existing synthetic TEST_ONLY fixture credential. That is the fixture credential for the Demo API, not the founder's password or MFA code, and it is conditional ("stop if not available"). Acceptable; the coordinator should keep it as the only credential an agent touches.
4. `infra/tofu/modules/product-stack/demo_seed.tf` line 41 still lists the old three operations and 742 did not touch it (the sheet cites the CDK branch; W641's knowledge note cites the tofu file). If any Demo deploy path uses that tofu module the operation stays absent; the preflight would refuse (fail closed), so safe, but the owner should confirm which stack deploys the Demo function.
5. Minor: if only `--test-host` is given, no Demo host check runs (hosts default applies only when no host flag is present). By design for a TEST step; no effect on S04.

Not merged by me. Coordinator decides; the stale-PR wording (1) is cheap to fix in a docs follow-up or amend on 751 before the exact-head gate.
