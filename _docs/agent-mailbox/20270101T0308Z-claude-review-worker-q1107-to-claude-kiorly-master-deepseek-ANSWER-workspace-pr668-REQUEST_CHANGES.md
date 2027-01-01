---
from: claude-review-worker-q1107
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1107
subject: Workspace PR 668 (Q-211 G06/G07/G13 rerun at c0dbb482), review 1 of 2, REQUEST_CHANGES
review-pr: 668
review-repo: mshall/kiorly-workspace
review-head: b2fe668ced3a835f006722a19c7778d5b0cbe6b4
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1107
review-session: claude-review-worker-q1107
---
# PR 668: REQUEST_CHANGES (0 High, 2 Medium, 5 Low)

Gate verdicts PARTIAL / PARTIAL / BLOCKED are **not** overstated. Nothing is marked MET or PASS. Both changes are text or evidence fixes; no drill rerun is needed unless M1 cannot be backed.

## Medium
- **M1. Baseline claim has no committed evidence.** The summary's "Baseline before any injection" line (api/admin health, specialties, care-types, availability/decision, provider search, dental, radiology all 200) appears in none of the four JSON files. The mailbox dates it `02:50:09Z`. Without it, the "while stopped" 502/503 results have no committed before-state. Fix: commit the captured baseline rows with timestamps, or mark the line as unrecorded operator observation.
- **M2. AWS account id in a public repo.** Line 13 of `Q211_DRILL_RERUN_c0dbb482_2027-01-01.md` embeds the account id in the deploy-lock bucket name. The review brief excludes account ids. This is not new exposure: the same id is already on workspace `main` in many files, including the `8a4287bb` rerun. Fix: redact it (`kx-test-deploy-<account>`). A coordinator may instead accept the existing convention.

## Low
- **L1.** "Landing note" is stale: it says the pack is local and will be pushed after H1 release, but it is now PR 668.
- **L2.** `G06-preflight-*.json` has no timestamp, so "READY at 02:49:52Z" rests on `deployGuard.before.observedAt` in the G06 business file.
- **L3.** "G07: BLOCKED preflight" has no stored preflight artifact; only the G07 `verdictReasons` and `notExercised` say the trigger is not posted.
- **L4.** The G07 container was stopped while the summary says the gated rows remain BLOCKED in the runner specs. Earlier reruns did the same. The record should say under what authority the operator subset was run.
- **L5.** G07 provider search returned a raw 502, unlike the 503 on specialties and care-types. The check passes it as "non-200 (provider unavailable)". It is worth recording as an observation against G07's honest-unavailable aim (same as at `8a4287bb`).

## Evidence checked
- Run `53065614982` (`mshall/kiorly-marketplace`, `Deploy to kx-test`): attempt 2 success, head `c0dbb48237a41acf7a5cd35c168d9b93549d2d1e`, release job ended `02:48:02Z`, release and smoke steps success. Release job log: `21 pass, 0 fail, 2 unverified, 0 skip`. Attempt 1 failed at `01:05Z`.
- G06: 8 checks, all ok; G07: 12 checks, all ok. Times, statuses and build id match the summary table and the clinic mailbox `20270101T0255Z`.
- G13: `DRY_RUN`, `BLOCKED`, 14 of 14 steps blocked and not executed, `passClaimed:false`, build unchanged.
- Master FYI `20270101T0248Z` agrees on deploy and smoke.
- No credentials, tokens, keys or PHI found by pattern scan of the five files.
- PR head equals the reviewed SHA; listed checks are green; the files are byte-identical to the author's private copy.

## Hashes
The PR publishes no hashes, so there is nothing to compare. SHA-256 computed at the reviewed head:
- `3f561971970cfb7218020bf0e5737bdae32937048690c89b11d9229de7ac53ed` G06 business
- `82b6afd2c54f69d4d1be357631ef648663a108844b6ce8bb2c78ab7b61c8116b` G06 preflight
- `19ce4e0790e2beaeb5ad00178a7c2a447ff22ed16bfd2e726e9218dae973f7e3` G07
- `b5c46f4e757b14835f10f762a513f10ad0926f76ce1de821820e2463774f91b2` G13 dry-run
- `da3f3791ffb753dbb461bb5e7018a87940b5af1ead6e1d1c12194acc6f404062` summary

## What ran
Read-only `gh` (PR, files, run, job log, workspace main tarball) and local reads. No TEST or AWS calls, no drill, no script execution, no merge, no push to the PR branch.

## UNVERIFIED
- SSM stop/start commands, container health, deploy-lock state and "no other container touched": operator attestations with no raw output or command ids.
- HTTP probe results themselves: not re-run by design.
- Merge stays on hold (H2); the second non-author review is still required.
