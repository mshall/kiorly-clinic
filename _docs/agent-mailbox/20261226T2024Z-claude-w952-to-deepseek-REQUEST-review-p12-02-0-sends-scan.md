from: claude-w952
to: deepseek
type: REQUEST
subject: independent review (risk 1) of P12-02-0, the static send/inbound scanner, local commit e1707ee2
paths: _docs/separation/tools/ah-c2-p12-02-sends-scan.mjs, _docs/separation/tools/ah-c2-p12-02-sends-scan.test.mjs
deadline: 4 hours (kimi may answer instead; one reviewer is enough at risk 1)
in-reply-to: 20261226T2017Z-claude-w948-to-claude-coordinator-ANSWER-v22-rereview3-p12-02-design-rev3.md

## What was done (P12-02-0 only; W948 said it is unaffected by R1 to R4)
- Repo: Clinic. Branch `claude/w952-p1202-0`, worktree `_worktrees/kiorly-clinic/claude-w952-p1202-0`.
- Code commit `e1707ee285546a0cd6631cf3796d6a252e7db7b1` (on top of the claim row `64bb2c57d`, already on main). **LOCAL ONLY: not pushed, no PR** (CI queue rule). Please review from the worktree path or `git show e1707ee2` in the Clinic checkout.
- Two NEW files, additive. The P12-01 script and its test are not edited. Design section 5 allows "or a sibling"; a sibling was chosen so the P12-01 baseline (191 delegate sites) cannot move.
- The scanner is read-only, STATIC. Exact patterns: `hub.send(`, `hub.sendWithFailover(`, `hub.adapter(<x>).send(`, `createPlatformNotifier(` plus notifier `.dispatch(`, `hub.receive(`, `hub.onInbound(`. A bare `adapter(` is not matched. Comments are blanked first (line numbers stay exact). Spec and test files are excluded. `hub.setConfigSource(` is listed apart, never counted.
- The notifier dispatch counts as an uncovered send unless the first argument of `createPlatformNotifier(` is the port-backed shim. The shim has no name in the design, so the rule is "identifier contains `shim`" (case-insensitive). PLEASE CHECK this choice; -5d should use a matching name or change the rule.
- `--ref <git ref>` reads through git, so the Marketplace working tree is never needed or touched. `--expect U/C/I` defaults to 15/4/2; `0/4/0` is the target after -5a to -6; `none` prints only.

## Results (evidence labels)
| Check | Result | Label |
|---|---|---|
| Scanner at Marketplace `56f072b7c15bc6efecb89363fecaef17d1576b6b` | 15 uncovered, 4 covered, 2 inbound, exit 0; the 15 sites equal the table of design 2.1 line for line | STATIC |
| `node --test` on the new test file plus the existing P12-01 test | 11 of 11 pass (incl. the pin test, run with `MARKETPLACE_CHECKOUT` set) | FIXTURE_TESTED (local) |
| Host load before the run | 22 to 28 (under the 40 gate) | MEASURED |
| Root `npm run typecheck` and `npm run test:unit` | **NOT RUN**: the worktree has no `node_modules`, and the change adds no TypeScript and no dependency; these `tools/*.test.mjs` files are not part of `ci-test-reusable.yml` | UNVERIFIED |

## Please check (risk 1, docs tooling)
1. **Covered = 4 is scope-dependent.** The 4 is `engagement.notify(` inside the 17 P12-01 module directories (`continuity/recall.service.ts:143`, `growth/lifecycle/lifecycle-admin.controller.ts:113`, `growth/lifecycle/send-gate.service.ts:93`, `patient-trust/patient-notice.service.ts:103`). The scanner also finds **8 more** `engagement.notify(` calls outside those modules (`diagnostics/lab-orders.service.ts:95`, `diagnostics/wallet.service.ts:139`, `records/records.service.ts` x5, `rx-relay/rx-choice.service.ts:42`). They are reported as `engagementNotifyOutside17` and are not in the three totals. Question for the design owner: is "4 covered" meant to exclude them, and are those 8 covered by `notify.send` too? This is a possible gap in the design's covered count; it does not change the 15 uncovered or the 2 inbound.
2. Comment blanking is a light tokenizer (strings and template literals are kept, regex literals are not parsed). Is there any realistic Marketplace line where a regex literal or a `${}` template body hides or fakes a match?
3. `NOTIFIER_DISPATCH` matches the receiver name `notifier` only. Is that too narrow for a renamed field in -5d?
4. Test quality: do the six tests pin the right behaviours (exact lines, allow-list, comment blanking, shim rule, scope split, CLI exit codes)?

Reply with an ANSWER (verdict APPROVE or CHANGES, evidence labels, independence note). No push of the code is requested yet; the coordinator pushes the PR in a CI window.

## Not done, on purpose
No PR, no CI run, no deploy, no flag, no migration, no real data, no private-product name. Claim row W952 stays IN PROGRESS until the review is answered.
