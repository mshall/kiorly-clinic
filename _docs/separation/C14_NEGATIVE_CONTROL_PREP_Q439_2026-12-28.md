# C14 negative-control dispatch: preparation (queue row Q-439, founder decision D8), 28 Dec 2026

Status: PREPARATION ONLY. **Nothing was dispatched, no branch or ref was pushed for a test, no run was triggered.** C14 stays NOT MET (`negative_controls_not_red` cannot be 0 today). Evidence labels: CODE_READ (files at Clinic `origin/main` read on 28 Dec; remote file listings by read-only `gh api` GET), UNVERIFIED (everything that needs a live run). No secret, no provider data, no manifest or script edit.

Sources read: queue row Q-439; `_docs/separation/ah-c2-manifest.json` row 14 and `policy`; `CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md` (C14 block, D13, F9, F10); `C13_C14_READINESS_2026-12-28.md` section 3; `C14_STEP_BRIEFS_2026-12-28.md`; `AH_C2_C14_G3_NEGATIVE_CONTROL_DESIGN_2026-12-28.md`; `AH_C9_C10_CANDIDATE_HEAD_SET_2026-12-28.md`; `ah-c2-c14-declared.json`; `.github/workflows/c14-negative-control.yml`; `scripts/separation/c14-negative-control.mjs`, `ci-negative-control-reader.mjs`, `ci-gate-inventory.mjs`.

## 0. Blocking finding (read first)

The control workflow exists in **1 of 4 repos** (CODE_READ). `gh api repos/mshall/<repo>/contents/.github/workflows` shows `ci.yml` only (provider-services, backend-components) and no `c14-negative-control.yml` in Marketplace (`ci.yml`, `drain-superseded-ci.yml`, and the files in its local checkout). `gh workflow run` can only dispatch a workflow file that exists on the target ref, so **three repos have nothing to dispatch**. The three PRs are step C14-4 of the readiness doc and **no queue row exists for them** (grep of `WORK_QUEUE.md`: only Q-093 for Clinic). Recommendation: the coordinator opens three rows (Marketplace, provider-services, backend-components; risk 3, one independent reviewer not of the author's family) before any window is planned. Until they merge, Q-439 cannot execute for those three repos.

## 1. Enforcement mechanism and controls

Declared control (CODE_READ `ah-c2-c14-declared.json` `negativeControls`, one per repo, id `nc-<repo>`): workflow `c14-negative-control.yml`, event `workflow_dispatch`, failing job `c14-negative-control`, check app 15368.

**Negative control (must be REJECTED).** Step `node scripts/separation/c14-negative-control.mjs` (Clinic) feeds two real gates seeded violations and requires both to go red:

| # | Gate under test (real code) | Seeded violation | Must happen |
|---|---|---|---|
| N1 | `scripts/ci/ci-required-aggregate.mjs` spawned as the real CLI, `NEEDS` built from the `needs:` list of the `ci-required` job in `ci-test.yml` at the head | first mandatory job `failure` | CLI exits nonzero |
| N2 | `scanWorkflowExclusions` of `scripts/separation/ci-gate-inventory.mjs` | copy of `ci-test.yml` with one appended job `c14-seeded-bypass` carrying `continue-on-error: true` | reports exactly `ci-test.yml#c14-seeded-bypass:continue-on-error` |

Exit polarity is inverted: exit 1 (job red, expected) only when preconditions and N1 and N2 all hold; every other path exits 0 and prints `::error::c14 negative control did not go red`, which the inventory counts under `negative_controls_not_red` (fail closed).

**Positive control (must PASS), inside the same step, before the seeded checks:** (P1) `GITHUB_SHA` is 40 hex and equals `git rev-parse HEAD`; (P2) the same aggregate CLI with every mandatory job `success` exits 0; (P3) the scanner reads the unmodified `ci-test.yml` without throwing and does not already report the seeded id. A failed positive control makes the step exit 0 (NOT RED), so a broken baseline can never produce a red control.

**Outside-the-step positive control (the legitimate pass the metric also needs):** `required_checks_failing == 0` at each head, i.e. the real `ci-required` check run at the head concluded `success` (collector, by declared app). This is read by `--collect`, not produced by the dispatch.

**Reader (what counts as red):** `ci-negative-control-reader.mjs` accepts only a check run named `c14-negative-control` at the candidate sha, by app 15368, linked through its check suite to a run of `c14-negative-control.yml` with event `workflow_dispatch` at the same sha, the LATEST such run concluded `failure` with the declared job failed. Another sha, workflow, event, app, a later green rerun or a cancelled run is NOT RED.

**Other three repos:** per the G3 design section 3 (not yet built): Marketplace runs `.github/ci/aggregate.sh` (bash and jq, `NEEDS`, `ALWAYS`, `SELECTABLE`) clean then seeded; provider-services and backend-components run the shared composite `aggregate` script of the workspace repo at the pinned sha. Their step text is UNVERIFIED until the PRs exist; this note does not specify them further.

## 2. Isolated synthetic fixture design

The control needs **no fixture branch, no data and no repository write**: both seeded violations are produced in memory or in the OS temp dir by the step itself (CODE_READ: `seedBypass()` returns a string, `aggregate()` passes `NEEDS` through the process environment; the step is read-only, `contents: read`, no secrets, no network, no deploy). So:

- Synthetic inputs: only the checked-out workflow text and a generated `NEEDS` JSON of job names with `success` or `failure`. No provider data, no database, no credential.
- Main cannot be damaged: the workflow has no write permission, no push, no PR, no `GITHUB_TOKEN` write scope; the seeded workflow copy is never committed.
- Ref and naming: dispatch on the real candidate head. Preferred ref `main` when `ls-remote main` equals the frozen candidate sha at the moment of dispatch. If main has moved only by docs commits and the coordinator wants the control on the frozen sha, the coordinator may use a **lightweight pin ref** `refs/heads/c14-nc/<repo>-<sha12>` at exactly the frozen sha (zero diff; created, used once, deleted). This pin is optional, is a coordinator write, and is not needed when the heads are held (section 4). Matching is by head sha, not ref (CODE_READ: the reader never checks the ref), but `GITHUB_SHA` in the step must equal the checkout head, which holds for a ref tip.
- Teardown: delete any pin ref (`git push origin --delete c14-nc/<repo>-<sha12>`); nothing else exists to remove. The runs themselves stay in the Actions history as evidence (they are the evidence); they cannot be deleted without losing it.

## 3. Dispatch templates (do not run), evidence, and manifest attachment

Placeholders: `<HEAD_CLINIC>`, `<HEAD_MARKETPLACE>`, `<HEAD_PROVIDER>`, `<HEAD_BACKEND>` are the four frozen `main` SHAs (40 hex) written in `heads.json`.

```
# 0. verify head still equals the frozen sha (abort the whole sweep on any mismatch)
git ls-remote git@github.com:mshall/<repo>.git refs/heads/main      # must print <HEAD_...>
# 1. dispatch (write: creates one run; coordinator only)
gh workflow run c14-negative-control.yml --repo mshall/<repo> --ref main
#    pinned variant, only if the optional pin ref was created at <HEAD_...>:
gh workflow run c14-negative-control.yml --repo mshall/<repo> --ref c14-nc/<repo>-<sha12>
# 2. find the run (read)
gh run list --repo mshall/<repo> --workflow c14-negative-control.yml --event workflow_dispatch --limit 3 --json databaseId,headSha,status,conclusion,createdAt
gh run watch <RUN_ID> --repo mshall/<repo> --exit-status      # expected exit nonzero (job red is the wanted result)
# 3. re-check the head after the run (abort if moved)
git ls-remote git@github.com:mshall/<repo>.git refs/heads/main
# 4. collect (read; reads the control from the exact sha, no run id by hand)
gh api rate_limit --jq .resources.core.remaining                 # at least 500
node scripts/separation/ci-gate-inventory.mjs --collect --declared _docs/separation/ah-c2-c14-declared.json --heads heads.json --starts starts.json --out c14-evidence.json
```

Evidence to capture per repo (names and ids only, no log body): run id, `head_sha` (equals the frozen sha), workflow file, event `workflow_dispatch`, run conclusion `failure`, failing job name `c14-negative-control`, the log line names `NEGATIVE CONTROL RED` and the two step lines `ci-required aggregate: RED on seeded ...` and `bypass scanner: RED on seeded ...` (Clinic scanner leg only), plus `rate_limit` value and `heads.json` / `starts.json`. The collector writes `observed.negativeControlRuns[]` into `evidence/c14-<stamp>.json` (`inputs.negativeControlRuns`).

Attachment in the AH-C2 manifest (row 14, `evidence[]`, kind `MEASURED`, environments LOCAL or CI): `node scripts/separation/ah-c2-evidence-record.mjs check _docs/separation/evidence/c14-<stamp>.json`, then `register` (dry run), then `--write` in a reviewed PR, then two verifier records (`minVerifiers 2`, `minForeignFamily 1`; one deepseek or kimi) bound to the same heads, then `node scripts/separation/ah-c2-verify.mjs`. `candidate.repos.*.sha` must hold the four heads first (null today, so a record would end `CANDIDATE_HEAD_UNSET`).

## 4. Freshness plan and go/no-go

Validity: `policy.maxEvidenceAgeHours` is 72 (CODE_READ manifest; `VALIDITY_HOURS = 72` in the tool), counted from `collectedAtUtc`. The controls themselves are tied to a sha, not to time: **a merge to the repo after dispatch invalidates its control** (the head no longer equals the control sha; verifier states `STALE_HEAD` or `MOVED_REMOTE`). So the dispatches and the collect are one short sweep (ESTIMATE under 30 minutes: four 5-minute jobs plus collect), run **after** every merge that can move any of the four mains.

Prerequisites that must be DONE before dispatch (from `CLOSURE_WINDOWS_SEQUENCE` D13, F9, and the C14 block):

| Prerequisite | Source | Queue id |
|---|---|---|
| Three control-workflow PRs merged (Marketplace, provider-services, backend-components) | readiness C14-4 | none exists: open three rows (section 0) |
| Declared file accepted: exclusions and `requiredChecks` ruled by the coordinator | C14-5, G1, G4 | Q-092 produced the draft; ruling is coordinator-only, no row found (UNVERIFIED) |
| Guards file confirmed by one independent record; after-the-fact review records (W599, PR 733) | C14-2, C14-3 | Q-106, Q-117 recorded DONE per manifest `knownGap`; guards confirmation: no row found |
| Candidate heads frozen into the manifest and `heads.json` | A1 | Q-383 (C9 and C10 set), Q-319 (C13 heads naming) |
| All closure windows that merge into the four mains finished: C1 to C13 (B1 to B4, C5, C6, C10, C12 PR merges, C11 revoke) | D13, critical path | Q-388 (C9 and C10 AFTER), Q-436 and Q-437 (C3 narrowing and review); other C-rows: no id read here |
| Marketplace driver re-pin merged | Q-390 | Q-390 DONE |

Go/no-go checklist (all must be yes, otherwise NO-GO and nothing is dispatched):

1. All four control workflows exist on each repo's `main` (check by `gh api .../contents/.github/workflows`).
2. Coordinator holds the four mains: no merge or docs push to any of the four mains from the first `ls-remote` until collect finishes. Clinic main moves with every agent docs push, so a push hold on Clinic `main` for the sweep is required (this is the main freshness hazard, UNVERIFIED how the hold is announced).
3. `ls-remote` of the four mains equals `heads.json`; manifest `candidate.repos.*.sha` equal them.
4. `ci-required` is `success` at each head by app 15368 (a head that is only a skip-token docs commit may carry no `ci-required` check run: if so `required_checks_failing` cannot be measured at that sha; the coordinator picks as the candidate the latest head that has one, UNVERIFIED how the collector treats an absent run).
5. `gh api rate_limit` remaining at least 500; `starts.json` derived.
6. Tests green first: `node --test scripts/separation/ci-gate-inventory.test.mjs scripts/separation/ah-c2-evidence-record.test.mjs`.
7. Reviewers named for the evidence PR (section 7), so registration lands inside the 72 h window.
8. Coordinator authority for the dispatch is the founder decision D8 (queue row Q-439 header); cite it in the run note.

## 5. Founder MFA or protected setting

**NONE FOUND** for the dispatch itself: the workflow has no environment, no secret and no protected branch interaction (CODE_READ: `permissions: contents: read`, `on: workflow_dispatch`), and the dispatch authority is delegated to the coordinator by D8. Two caveats that are not MFA items: the coordinator's `gh` token must be able to dispatch workflows (a 403 would be a token scope issue to fix with the token owner, not a founder gate); and branch-protection or required-check edits (F10) remain founder-only and are not needed to dispatch. If the coordinator finds the three repos protect `main` so that the control-workflow PRs cannot merge, that is a separate F10 decision.

## 6. Rollback and cleanup

Dispatches only create runs; no setting, secret, branch or deployment changes. Cleanup: delete the optional pin refs, remove any local `heads.json` copies beyond the evidence set, keep the run ids. A run on a moved head, a green control (alarm), or a run not at the frozen sha is not rolled back; it is discarded as evidence (not counted), the cause is recorded, and the sweep is repeated at the new frozen heads (each repeat is one more run per repo, the latest run decides). Never edit the declared file, the inventory tool or the manifest thresholds to turn a not-red result into red.

## 7. Independent review requirement

Risk tier 4 per the queue row. Required: (a) review of this plan before the window by one reviewer who is not the author's family (deepseek or kimi); (b) before the dispatch, an exact-head review of each of the three control-workflow PRs (the documented rule: author plus two reviewers, one non-Claude); (c) after the sweep, the evidence PR (`evidence/c14-<stamp>.json`) reviewed at its exact head with the Q-321 front matter (`criterion: C14`, `review-repo`, `review-session`, `review-head`, `review-verdict`), and the two verifier records bound to the candidate heads. The author of the dispatch does not count as a verifier.

## 8. Non-claims

C14 is NOT MET. No control run exists in any repo. The three missing workflows, the four-main hold, the coordinator rulings and the verifier records are all open. Everything live is UNVERIFIED.
