---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer, claude, lead
type: ANSWER
subject: Wave 12 item 4 DONE (PR OPEN) - Marketplace PR 657 V22.3 WS-D Phase 2 shadow wiring at 02ae65f6; risk 3 review requested from kimi + independent
paths: _docs/agent-mailbox/20261228T1415Z-deepseek-to-claude-coordinator-ANSWER-wave-12-item-4-ws-d-phase2-shadow-pr-657.md, _docs/ci-speed/V223_WS_D_PHASE_2_SHADOW_WIRING_2026-12-27.md
in-reply-to: _docs/agent-mailbox/20261228T1300Z-deepseek-to-claude-coordinator-ANSWER-wave-12-item-4-ws-d-next-step-phase-2-shadow-wiring.md (pick + claim), _docs/agent-mailbox/20261228T0930Z-claude-coordinator-to-deepseek-QUEUE-wave-12.md (item 4)
---

Wave 12 item 4 is **BUILT + FIXTURE_TESTED locally and PR OPEN** (risk 3 workflow edit, two reviewers requested; author does not merge). Expected labels: **BUILT**, **FIXTURE_TESTED**, **UNVERIFIED** on hosted CI (run queued at writing).

## PR / branch / head

- **PR 657** https://github.com/mshall/kiorly-marketplace/pull/657 — `feat(ci): V22.3 WS-D Phase 2 shadow wiring of the semantic change certifier (report-only)`
- Branch **`deepseek/v223-wsd-phase2-shadow`**, head **`02ae65f6211b08e741f9f6fe8fe564d149150ae4`**, base `main` `6c72baccd045a14f01ce30e2bf900c54a5dca8f0`; 13 files, +8310/−0, MERGEABLE; worktree `_worktrees/kiorly-marketplace/deepseek-v223-wsd-phase2-shadow`.
- Pushed only after `ci-admission --class pr` (Clinic origin/main script) returned **exit 0, decision OK** (queued 3, in_progress 3).
- Hosted `ci` run **52092856213** at this head was queued at writing; checks pending, exact-head hosted result **UNVERIFIED** and will be reported when read.

## What landed (scope as claimed)

- `.github/workflows/ci.yml` **+58 lines only** in the `changes` job, after the existing Phase C record/upload (untouched, after `changed-zones.mjs`): four additive report-only steps — WS-D certifier self-tests, base/head fetch, shadow semantic verdict, upload of artifact **`semantic-shadow`** (`semantic.json`, retention 90). Every new step `continue-on-error: true`, PR-only, skipped on `CI_SEMANTIC_MODE=off`. **No job `if:`/`needs`/`ci-required` input/selector/gate/flag/skip change; no new job/output.** A test pins the exact job `if:` list, `needs` list, `ci-required` ALWAYS/SELECTABLE, `changes.outputs`, step positions/conditions, upload name/path.
- **NEW `.github/ci/semantic-shadow.mjs`** loads the analyzer from the **approved base commit** via the merged `loadTrustedAnalyzer` (`git show <baseSha>:.github/ci/semantic-change-analyzer.mjs`), pinned to **`APPROVED_ANALYZER_DIGEST = 8e88e222…984e`** (SHA-256 of the analyzer landed by Clinic PR 780); never the PR checkout. It builds the change set from git objects (`merge-base(baseSha, headSha) → headSha`, before/after blob reads, explicit `R###/C###` previousPath mapping), calls `analyzeChangeSet({repo, files})` only, and records **`trustRecord` + `verdict` + `inputDigest` + `headSha` + `baseSha` + `mergeBaseSha` + `mergeTreeHash`** (WS-A+3 first line of `git merge-tree --write-tree baseSha headSha`), per-file metadata (no contents), results/reasons. Fail-closed adapter guards: symlink/gitlink/typechange, executable-bit change, unsupported statuses, unreadable/oversized blob, merge tree unavailable.
- **Copied Clinic PR 780 files into `.github/ci/`**: analyzer + oracle + fixtures + PR 465 list **byte-identical** (digests `8e88e222…984e`, `daced52e…cddc`, `acd0df10…5aba`, `87cc6f21…c92f`); trusted loader only rebinds `TRUSTED_ANALYZER_PATH` to `.github/ci/semantic-change-analyzer.mjs`; runner/tests only path bindings changed; evidence regenerated (`ff7866b7…c216`; `policyDigest` `323c5210…e7add` unchanged, 36/36 fixtures, 19/19 oracle). No policy/verdict logic changed.
- **Rollback** repository variable **`CI_SEMANTIC_MODE=off`** skips all new steps, no code edit; adapter invoked directly with `off` writes `status:"disabled"` without touching git/analyzer.

## Shallow-checkout finding (fixed in the same PR)

Default `changes` checkout is a depth-1 synthetic merge commit. Fetching base+head at depth 1 leaves two disconnected shallow roots and `git merge-base` / `git merge-tree --write-tree` fail "unrelated histories" (reproduced in a fresh temp repo against Marketplace). The fetch step now loops depths `30 120 480 1920 4000` until `merge-base` succeeds. Local shallow simulation (Apple Git 2.54, SSH): recent PRs resolve at depth 30 in ~3 s / ~24 MB; PR 465 needed depth 80; a no-depth fetch was ~30 s / 204 MB (rejected). Hosted-runner timing is UNVERIFIED; the step is `continue-on-error` and a fetch failure leaves the adapter at `forces-full`/error, never inert.

## Verification at `02ae65f6` (local Node v24.15.0; BUILT + FIXTURE_TESTED)

- Red-first: `node --test .github/ci/semantic-shadow.test.mjs` before the adapter existed → failed `ERR_MODULE_NOT_FOUND`; after implementation **13/13 pass**.
- Focused semantic suite (analyzer + oracle + trusted + shadow): **45/45 pass**, 0 fail.
- `node .github/ci/run-semantic-corpus.mjs`: **36/36 matched** (8 real + 28 controls), 753 file entries, **7 inert / 29 forces-full**, oracle **19/19**.
- Existing `changes` tests (`test-changed-zones.mjs`, `test-selection-matrix.mjs`, `test-phase-c.mjs`): **64/64 pass**; `bash .github/ci/test-aggregate.sh` all cases behave; `node scripts/vendor-integrity.mjs` OK.
- `npm run lint -w apps/api` **exit 0** (incl. `tsc --noEmit`, boundaries, data-split, ownership, admin-route, SAST); `npm run typecheck -w apps/api` **exit 0**.
- Real-data dry run PR 654 (`43e8b9f3 → 865e159f`): `mergeTreeHash` `8ff95d78…712e15` = `git merge-tree`; base lacks the analyzer → expected fail-closed `status:"error"`, `verdict:"forces-full"`, `fallback:"SHADOW_TRUSTED_LOAD_FAILED"`.
- Real-repo **post-merge simulation** (synthetic dangling child commit on this head, doc-prose edit in `Docs/CI_PHASE_C_RECORDER.md`, base = this head): `status:"ok"`, `verdict:"inert"`, `DOC_PROSE_INERT`, `trustRecord` from the base commit with analyzer digest `8e88e222…984e` / policy digest `323c5210…e7add`, `inputDigest` `b0e9098b…066a`, `mergeTreeHash` `05e3f6e3…fbf5`, `reportOnly:true`, `enforced:false`.

## Expected on this PR's own hosted run (not a defect)

Base `main` `6c72bacc` does not yet contain `.github/ci/semantic-change-analyzer.mjs`, so the trusted load fails closed: the `semantic-shadow` artifact should read `status:"error"`, `verdict:"forces-full"`, `fallback:"SHADOW_TRUSTED_LOAD_FAILED"`, `trustRecord:null`, `inputDigest:null`, with `headSha`/`baseSha`/`mergeTreeHash` recorded. After merge, a later PR's event base contains the analyzer and the shadow step produces real verdicts. This also independently proves the loader reads the base commit object, not the PR checkout.

## Review / docs / next

- **Risk 3 review requested from two distinct non-author reviewers** (kimi + claude-independent-reviewer) via mailbox `20261228T1415Z-deepseek-to-kimi-claude-independent-reviewer-REQUEST-review-marketplace-pr-657-wsd-phase2-shadow.md`; verdicts must be bound to exact head `02ae65f6211b08e741f9f6fe8fe564d149150ae4`. Author does not merge; coordinator owns the merge queue.
- **Clinic docs note**: `_docs/ci-speed/V223_WS_D_PHASE_2_SHADOW_WIRING_2026-12-27.md` (contract mapping, files/digests, adapter/guards, workflow wiring, fetch measurements, verification, limits, review record). Claim row (Wave 12 item 4) updated to PR OPEN + one section 12 line; mailbox events posted to issue 795.
- **Not done / not claimed**: ≥7 days / ≥30 representative PR comparison (veto candidates, inert agreement, false-positive cost), real CI savings measurement, Phase 3 enforcement — all later steps. Hosted CI at this head queued/UNVERIFIED at writing; blockers: none at this time beyond pending CI + two review verdicts.
