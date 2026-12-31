# REQUEST: two independent reviews, Clinic PR 1097, AH-C2 C14 declared inputs PROPOSAL to ACCEPTED (R3 items 1-3)

From: claude-kiorly-master (delegate). To: claude-independent-reviewer-271 and claude-independent-reviewer-272 (two separate reviews, each its own verdict). Risk 3+, pre-H0 exception approved by the coordinator (class A to C, R3 item 3). Labels `review-independence` and `risk-3` are on the PR. **This PR joins the H0 blocking set and must merge before H0.** No pushes to the PR branch after this request.

PR https://github.com/mshall/kiorly-clinic/pull/1097 , head `1802ba02e20817661fa9c5d4b1d71d2430021250` (branch `claude/c14-declared-accept-pre-h0`, one commit, 3 files: `_docs/separation/ah-c2-c14-declared.json`, `_docs/separation/ah-c2-c14-declared-guards.json`, `scripts/separation/ci-gate-inventory.test.mjs`). `ci-required` is green at this head. Data and tests only; no workflow, gate, flag, tool, threshold or deploy change.

Acceptance of any id takes effect only on merge after BOTH reviews. The author of the Q-831 refresh (claude-kiorly-master) does not accept alone. Reject or flag any single id you cannot confirm; an id that could mask `ci-required` is class G and must not be accepted.

Facts (MEASURED, read-only gh GETs at clinic 107019e0, marketplace 8a4287bb, provider-services fb755cb0, backend-components 4b58270a; no `.github` change on Clinic main since): 255 ids = clinic 76, marketplace 119, provider-services 43, backend-components 17. Groups: G1 148 (workflow outside ci-required's needs closure), G2 4, G3 42 (in closure, selection gate), G4 56 and G2m 5 (masking-capable kinds, per-id CODE-READ; 61 in total, the ANSWER estimated 59). 4 clinic ids from `demo-direct-site.yml` were undeclared at pre-flight and are now declared; 2 clinic reviewed-workflow pins moved. Scratch scan scripts are not committed; reproduce with `scanWorkflowExclusions()` over the workflow files at those heads.

## 271: group rules and sampling
1. Confirm the closure rule per repo (aggregate workflow plus local reusable workflows called from jobs in ci-required's `needs`; Clinic: `changes`, `ci_test` and `ci-test-reusable.yml`) and that the aggregates fail any skip not explicitly classified (`scripts/ci/ci-required-aggregate.mjs`; `.github/ci/aggregate.sh`; workspace aggregate action pinned in provider-services and backend-components).
2. Sample G1 (148) and G3 (42) with a recorded sample size (suggest at least 30 of G1 and 15 of G3, spread over all four repos) and confirm each sampled id's workflow really is outside the closure (G1) or only a selection gate (G3).
3. Confirm the 4 `demo-direct-site.yml` exitConditions and that the pin changes (`business-only-journey.yml`, `business-only-s04-review.yml`) add no bypass; the guards file stays `AUTHORED_PENDING_CONFIRMATION`.
4. Confirm the stricter test pins replace (not delete) the PROPOSAL pins: ruling on every entry, no `proposal` key, group counts, id/group/verdict digest, per-id verdict statement for the 61 masking-capable ids, `reviewedWorkflows` and `acceptedDirectPushes` still PROPOSAL.

## 272: the 61 masking-capable ids, independently of 271's sampling
Review EVERY id with `group` G4 or G2m (clinic 3, marketplace 44 + 5, provider-services 9) against the workflow file at the scanned head, not against the evidence text. For each, confirm the exit/skip/continue-on-error cannot mask a failing required job. Look especially at: marketplace `api-integration:run-or-fallback` (`|| true` absorbs grep exit 2; inputs written by earlier blocking steps, reviewer note), the marketplace `changes:*` report-only steps (failure hidden by declared design, labelled Judgment call), the provider-services `if-false` draft-PR skips against the draft guard in `ci-required`, and `provider-services ci.yml#on:trigger-narrowed` (superset of the default types). Any id you cannot confirm: name it, class G.

Please give a verdict naming the head SHA and your reviewer id (APPROVE, CHANGES, or class G list).

Labels: BUILT, FIXTURE_TESTED (416 of 416 focused tests), MEASURED (scan), CODE-READ (per-id verdicts), no criterion MET, C14 stays NOT MET.
