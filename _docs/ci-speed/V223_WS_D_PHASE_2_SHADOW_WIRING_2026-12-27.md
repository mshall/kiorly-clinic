# V22.3 WS-D Phase 2 — shadow wiring of the semantic change certifier in the Marketplace `changes` job (report-only)

| | |
|---|---|
| Lane | V22.3 WS-D Phase 2 — the next step after merged Clinic PR 780 (W882 conditions C1–C3 closed; Wave 12 item 4) |
| Contract | `_docs/ci-speed/V223_WS_D_CONDITIONS_CLOSURE_2026-12-28.md` §2.4/§6; `_docs/ci-speed/V223_WORKSTREAM_D_SEMANTIC_CHANGE_ANALYZER_2026-12-27.md` §6 step 3 |
| Owner / reviewers | DeepSeek / **two distinct non-author reviewers bound to the exact head** (kimi + claude-independent-reviewer); **risk 3 workflow edit; author does not merge** |
| Marketplace PR | **mshall/kiorly-marketplace#657** https://github.com/mshall/kiorly-marketplace/pull/657 — branch `deepseek/v223-wsd-phase2-shadow`, head **`02ae65f6211b08e741f9f6fe8fe564d149150ae4`**, base `main` `6c72baccd045a14f01ce30e2bf900c54a5dca8f0`; 13 files, +8310/−0 |
| What this PR is | Additive, report-only shadow step set in the existing `changes` job: loads the certifier from the approved base commit via `loadTrustedAnalyzer` (never the PR checkout), records `trustRecord` + `verdict` + `inputDigest` + `headSha` + `baseSha` + `mergeBaseSha` + `mergeTreeHash` in `semantic.json`, uploads it as artifact `semantic-shadow`. Rollback: repository variable `CI_SEMANTIC_MODE=off` |
| What this PR is NOT | No job `if:` / `needs` / `ci-required` input / selector / gate / flag value / skip rule change; nothing is skipped or narrowed; no deploy; no CI savings claimed or measured; Phase 3 enforcement and the ≥7 days / ≥30 PR observation are later steps |
| Evidence labels | **BUILT**, **FIXTURE_TESTED** (local Node v24.15.0, offline unit/corpus/CI-self tests, real-repo dry runs); hosted CI at writing: run `52092856213` queued, **UNVERIFIED** on the hosted runner until its `changed paths` job and `semantic-shadow` artifact are read |

## 0. Result

The merged Phase 1 certifier is now **wired in shadow only**: an additive block of four report-only steps after the existing Phase C record/upload in the Marketplace `changes` job. Every new step is `continue-on-error: true`, is PR-only, and is skipped when the repository variable `CI_SEMANTIC_MODE=off`. No job or gate reads the new artifact.

- **Trusted base load**: `.github/ci/semantic-change-trusted.mjs` (the merged loader, with only `TRUSTED_ANALYZER_PATH` rebound to `.github/ci/semantic-change-analyzer.mjs`) is called as `loadTrustedAnalyzer({ repoRoot, baseRef: baseSha, expectedDigest: APPROVED_ANALYZER_DIGEST })`. The analyzer blob is read with `git show <baseSha>:.github/ci/semantic-change-analyzer.mjs` and pinned to `8e88e222…984e`, the SHA-256 of the analyzer landed by Clinic PR 780. A PR that commits a different analyzer (or any base whose blob differs) fails closed, never certifies with the PR copy.
- **Change set from git objects**: diff `merge-base(baseSha, headSha) → headSha` (the GitHub PR-files change set), before blobs from the merge base, after blobs from the head; `git diff --raw -z -M --full-index` statuses are mapped explicitly (`R###`/`C###` keep `previousPath`); the working tree is never read for contents.
- **Artifact**: `semantic.json` (artifact name **`semantic-shadow`**, retention 90 days) carries `verdict`, `class`, `narrowAllowed`, `fallback(s)`, `inputDigest`, `trustRecord`, `headSha`, `baseSha`, `mergeBaseSha`, `mergeTreeHash`, per-file metadata (`changeSet.files`: path, previousPath, status, raw status, modes, before/after SHA-256 — no file contents), analyzer `results` and `reasons`.
- **Fail closed**: every error or adapter guard yields `verdict: "forces-full"` with a machine `fallback` code (`status: "error"` or `"fail-closed"`), and the adapter never throws on bad input.
- **Expected on this PR's own run**: `main` does not yet contain `.github/ci/semantic-change-analyzer.mjs`, so the trusted load fails closed — the artifact is expected to read `status: "error"`, `verdict: "forces-full"`, `fallback: "SHADOW_TRUSTED_LOAD_FAILED"`, `trustRecord: null`, with `headSha`/`baseSha`/`mergeTreeHash` still recorded. After this merges, a PR's event base contains the analyzer and the step produces real shadow verdicts. This is by design, not a wiring failure.

## 1. Files landed in Marketplace (`.github/ci/` + one workflow hunk)

Copied from merged Clinic PR 780 (`8c80bb85`, Clinic `origin/main` `a77400b99`/earlier read; same blobs on `e8777de98`):

| Marketplace path | Origin / adaptation | SHA-256 |
|---|---|---|
| `.github/ci/semantic-change-analyzer.mjs` | **byte-identical** to Clinic `scripts/ci/semantic-change-analyzer.mjs` (PR 780 analyzer) | `8e88e2223e6bbfbfe5a3d717cb0f5a472b8f02f1a6b2c03bd8b6432da94b984e` |
| `.github/ci/semantic-change-oracle.mjs` | **byte-identical** to Clinic PR 780 oracle | `daced52ec23ddd73338e972dd3567ef4ab71a9bde0722baacbcf14d718bbcddc` |
| `.github/ci/semantic-corpus/fixtures.json` | **byte-identical** (36 fixtures, 753 file entries) | `acd0df1041ca387d9281a035cae018fad65480db6c8b636534b0a04a030f5aba` |
| `.github/ci/semantic-corpus/pr465-run-51198380967.files.json` | **byte-identical** 707-entry real PR 465 list | `87cc6f21fef76239c7ebcb8afbca38f8e5fce7e0871d7479bc54cd3207cac92f` |
| `.github/ci/semantic-change-trusted.mjs` | merged loader; **only** `TRUSTED_ANALYZER_PATH = '.github/ci/semantic-change-analyzer.mjs'` + comments differ; loading/hashing/pin/trustRecord logic unchanged | `77f0cf028f3e578114bcf3b27eba2852ae0d14ee244fa7e5e2f5b81fc9b6dda1` |
| `.github/ci/run-semantic-corpus.mjs` | merged runner; `ARTIFACTS` and `oracle.module` paths → `.github/ci/…`; evidence `label` updated to say Phase 2 shadow is report-only; no analyzer/policy logic | `453649d8b24c8f51149c22bc211643276a1acaa85b03336b7589ef4ed80459bd` |
| `.github/ci/semantic-change-analyzer.test.mjs` | merged analyzer tests; only run-path comments changed | `9a549716e1b73132184ce82e2dbdf72b3b7a8ed8111f607599814b25eb28c498` |
| `.github/ci/semantic-change-oracle.test.mjs` | merged oracle tests; only run-path comment changed | `c1e439193ff1f2020f6eaf38e08c5a28c04be5bb6dc3b56e07af416cd18813ea` |
| `.github/ci/semantic-change-trusted.test.mjs` | merged loader tests; temp-repo fixture writes the analyzer at `.github/ci/…` (was `scripts/ci/…`); assertions unchanged | `17d994a5f2b3f9961c46b59c63206ee1d1515f626e1c6b61e7508e9745771151` |
| `.github/ci/semantic-corpus/corpus-run.evidence.json` | regenerated by the Marketplace runner: same 36/36 results, 7 inert, 29 forces-full, oracle 19/19, `policyDigest` `323c5210…e7add`; artifact digests are the Marketplace-copy digests above | `ff7866b74890e9d7975c8e96821c99b63b928c39c2b02a691f82411020a6c216` |
| `.github/ci/semantic-shadow.mjs` | **new** shadow adapter (this PR) | `a75ff63b3806727662e0bf8a0a284f22c9440f48428cd96d54ac7b785d08cd54` |
| `.github/ci/semantic-shadow.test.mjs` | **new** red-first tests (13 cases) | `e854dfb63dfd2acd7c64ff684bada3e3fd7e7d607cebd1e5970a027f0f5eb577` |
| `.github/workflows/ci.yml` | **+58 lines only** inside the `changes` job after `Phase C selection record (upload)`; no existing line changed | — |

No Clinic logic, policy, verdict rule or threshold changed. The analyzer header comment inside the byte-identical copy still says "not wired into any workflow": that is the frozen Clinic PR 780 snapshot text; the Marketplace wiring is this adapter/step and is documented here and in `.github/ci/semantic-shadow.mjs`. Changing the analyzer text would break the approved digest pin.

## 2. Adapter `semantic-shadow.mjs` (new, report-only)

Invocation from the workflow: `node .github/ci/semantic-shadow.mjs --repo-root . --out "$RUNNER_TEMP/semantic.json"`.

Env supplied by the step: `BASE_SHA` = `github.event.pull_request.base.sha`, `HEAD_SHA` = `github.event.pull_request.head.sha`, `PR`, `BASE_REF`, `RUN_ID`, `RUN_ATTEMPT`, `REPO`, `CI_SEMANTIC_MODE` = `${{ vars.CI_SEMANTIC_MODE }}`.

Flow:

1. **Mode**: `CI_SEMANTIC_MODE=off` (case-insensitive, trimmed) → writes `{mode:"off", status:"disabled", verdict:null, trustRecord:null, inputDigest:null}` and returns without touching git, the analyzer or the loader. Any other value, including unset, is `shadow`.
2. **Input validation**: `BASE_SHA`/`HEAD_SHA` must be 40-hex; otherwise `status:"error"`, `fallback:"SHADOW_INVALID_INPUT"`, `verdict:"forces-full"`.
3. **Merge base**: `git merge-base baseSha headSha` → `mergeBaseSha`; failure → `SHADOW_NO_MERGE_BASE` (forces-full/error).
4. **Merge tree (WS-A+3)**: first line of `git merge-tree --write-tree baseSha headSha` → `mergeTreeHash`; unavailable/conflicting → guard `SHADOW_MERGE_TREE_UNAVAILABLE` (forces-full, `mergeTreeHash:null`).
5. **Trusted load**: `loadTrustedAnalyzer({repoRoot, baseRef: baseSha, expectedDigest: APPROVED_ANALYZER_DIGEST})`; any failure → `SHADOW_TRUSTED_LOAD_FAILED` (forces-full/error, `trustRecord:null`). On success `trustRecord(loaded)` is recorded verbatim: `schema`, `baseCommit`, `analyzerPath`, `analyzerDigest`, `policyDigest`, `policyVersion`, `policySources`.
6. **Change set**: `git diff --raw -z -M --full-index --no-ext-diff --no-textconv mergeBaseSha headSha`; NUL-separated parser; `A→added`, `M→modified`, `D→removed`, `R###→renamed` (with `previousPath`), `C###→copied`; before/after blobs read with `git cat-file blob <sha>` (never the working tree), max blob 8 MiB. Each record keeps old/new mode and raw status.
7. **Analyzer**: `loaded.analyzer.analyzeChangeSet({repo: REPO, files})` only — no policy override is passed. `verdict`, `class`, `narrowAllowed`, `fallback(s)`, `inputDigest`, `results`, `reasons` are copied to the artifact.
8. **`inputDigest` is independently recomputable** from `changeSet.files`: the analyzer's formula is `sha256(sorted lines of "<status>:<previousPath ?? ''>:<path>:<beforeSha256 ?? '-'>:<afterSha256 ?? '-'>")`; the test asserts this recomputation equals the recorded `inputDigest`.

**Adapter guards** (the only logic outside the frozen analyzer; conservative, can only turn a result into `forces-full`, status `"fail-closed"`):

- `SHADOW_NON_REGULAR_FILE` — symlink (`120000`) / gitlink (`160000`) / git typechange `T` on either present side. The analyzer input schema has no mode field, so without this a `Docs/x.md` symlink would pass the path-only `DOC_PROSE_INERT` rule; the test proves the guard turns the analyzer's `inert` into `forces-full`.
- `SHADOW_MODE_CHANGED` — regular mode change `100644 ↔ 100755`; token equality cannot see the executable bit.
- `SHADOW_UNSUPPORTED_DIFF_STATUS` — any status other than `A/M/D/R*/C*/T`.
- `SHADOW_BLOB_UNREADABLE`, `SHADOW_BLOB_TOO_LARGE` — a missing/unreadable/oversized blob (content omitted → analyzer forces full too).
- `SHADOW_MERGE_TREE_UNAVAILABLE` — no WS-A+3 merge tree.
- `SHADOW_DIFF_FAILED`, `SHADOW_DIFF_PARSE_FAILED`, `SHADOW_ANALYZE_FAILED`, `SHADOW_INTERNAL_ERROR` — adapter failures.

When any guard fires, `fallback` is the first guard code, `fallbacks` is the union of guard codes and analyzer fallbacks, `analyzerVerdict`/`analyzerFallback` preserve what the frozen analyzer said, and `results` stay recorded. The CLI logs a one-line summary and exits 0 for both `ok` and fail-closed artifacts (the upload step then runs); only an un-writable artifact returns non-zero.

**Why `merge-base → head` for the diff**: this is the same change set the existing selector reads from GitHub's `pulls/{n}/files` (merge-base three-dot semantics), so "selector narrowed vs certifier forces-full" comparison is apples-to-apples. Before blobs come from the common ancestor, after blobs from the PR head. The trusted analyzer base is still the event `baseSha`; `mergeBaseSha` is recorded separately so an advanced base is not attributed to the PR (test: a base-only commit does not enter the change set; `mergeTreeHash` is the merge of the advanced base and the head, distinct from both trees).

## 3. Workflow wiring (`.github/workflows/ci.yml`, `changes` job only)

Four new step names, all after the existing Phase C record/upload (which are untouched):

1. `V22.3 WS-D certifier self-tests (report-only)` — `node --test .github/ci/semantic-change-analyzer.test.mjs .github/ci/semantic-change-oracle.test.mjs .github/ci/semantic-change-trusted.test.mjs .github/ci/semantic-shadow.test.mjs`.
2. `V22.3 WS-D shadow fetch base and head objects (report-only)` — fetches the event base + PR head with history (see §4).
3. `V22.3 WS-D shadow semantic verdict (report-only)` — runs the adapter, writes `$RUNNER_TEMP/semantic.json`.
4. `V22.3 WS-D shadow semantic verdict upload` — `actions/upload-artifact@cf430e03…` (v7.0.2, same pin Phase C uses), artifact `semantic-shadow`, path `${{ runner.temp }}/semantic.json`, retention 90, `if-no-files-found: ignore`.

Every new step: `if: github.event_name == 'pull_request' && vars.CI_SEMANTIC_MODE != 'off'` (upload: `if: always() && github.event_name == 'pull_request' && vars.CI_SEMANTIC_MODE != 'off'`) and `continue-on-error: true`. No new job, no output, no `needs` entry, no aggregate input.

A test in `semantic-shadow.test.mjs` pins the "no selector/gate change" invariant independently of this prose: it asserts the exact `if:` list of all jobs, the exact `needs` list of all jobs, `ci-required.ALWAYS`, `ci-required.SELECTABLE`, the `changes.outputs` keys, every new step's position/condition/`continue-on-error`, the upload name/path, and that the fetch step never uses only `--depth=1` and loops `30 120 480 1920 4000`. `test-selection-matrix.mjs`, `test-phase-c.mjs`, `test-changed-zones.mjs` and `test-aggregate.sh` pass unchanged.

**Rollback**: set repository variable `CI_SEMANTIC_MODE=off` (same pattern as `CI_FORCE_FULL`; no code edit). The four new steps are skipped. Invoked directly with `off`, the adapter also writes a `disabled` artifact and does no work. Unset or any value other than `off` = shadow.

## 4. Shallow-checkout fetch: measured finding and fix (why the step is not depth-1)

The default `actions/checkout` on `pull_request` leaves a **shallow depth-1 checkout of the synthetic PR merge commit**. Fetching the event base and PR head with `--depth=1` leaves them as two **disconnected shallow roots**: `git merge-base` and `git merge-tree --write-tree` then exit 128 with "refusing to merge unrelated histories" (reproduced in a fresh temp repo against `github.com:mshall/kiorly-marketplace`, 27 Dec 2026). That would turn every shadow run into a fail-closed error, so the fetch step deepens until `git merge-base` succeeds:

```sh
for depth in 30 120 480 1920 4000; do
  git fetch --no-tags --depth="$depth" origin "${BASE_SHA}" || true
  git fetch --no-tags --depth="$depth" origin "refs/pull/${PR}/head" || git fetch --no-tags --depth="$depth" origin "${HEAD_SHA}" || true
  if git cat-file -e "${BASE_SHA}^{commit}" && git cat-file -e "${HEAD_SHA}^{commit}" \
     && git merge-base "${BASE_SHA}" "${HEAD_SHA}" >/dev/null 2>&1; then break; fi
done
git cat-file -e "${BASE_SHA}^{commit}"; git cat-file -e "${HEAD_SHA}^{commit}"; git merge-base "${BASE_SHA}" "${HEAD_SHA}" >/dev/null
```

Measured in local shallow simulations against Marketplace (Apple Git 2.54, SSH fetch from this host; **not** hosted-runner timings and not a CI savings claim):

| Scenario | Depth that resolved | Fetch time (base+head) | `.git` after (incl. depth-1 main) |
|---|---|---|---|
| recent PR (653, base = main tip; 654, merged) | 30–50 | ~3.2–3.4 s | ~22–24 MB |
| long-lived PR 465 (`78a453b4 → bd7c8eaa`) | depth 1 fails, depth 20 fails, **depth 80 resolves** | ~5–6 s per depth step; reaches 120 in the loop | ~56 MB at depth 80 |
| no-depth fallback (rejected) | — | 14.5 s base + 15.7 s head | 204 MB (too heavy) |

The history has ~1.8k commits; depth 4000 therefore covers the whole history for the rare old branch. `continue-on-error: true` keeps the fetch report-only: if it fails, the adapter records `SHADOW_NO_MERGE_BASE` / `SHADOW_TRUSTED_LOAD_FAILED` as `forces-full` (never inert), and the job continues. The new work stays inside the existing `changes` job 5-minute timeout by design; hosted timing is **UNVERIFIED** at writing (run `52092856213` queued).

## 5. Verification (local, Node v24.15.0; all offline except the fetch measurements above)

| Command / check | Result |
|---|---|
| **Red-first**: `node --test .github/ci/semantic-shadow.test.mjs` written before `.github/ci/semantic-shadow.mjs` existed | failed with `ERR_MODULE_NOT_FOUND` for `semantic-shadow.mjs`; after implementation **13/13 pass** |
| `node --test .github/ci/semantic-change-analyzer.test.mjs .github/ci/semantic-change-oracle.test.mjs .github/ci/semantic-change-trusted.test.mjs .github/ci/semantic-shadow.test.mjs` | **45/45 pass**, 0 fail (32 copied Clinic cases + 13 shadow cases) |
| `node .github/ci/run-semantic-corpus.mjs` | **36/36 matched** (8 observed real + 28 constructed controls), 753 file entries, 7 inert / 29 forces-full, no mismatches, oracle **19/19**, `policyDigest` `323c5210…e7add`; evidence byte-stable |
| `node --test .github/ci/test-changed-zones.mjs .github/ci/test-selection-matrix.mjs .github/ci/test-phase-c.mjs` | **64/64 pass**, 0 fail (workflow parsed: jobs/needs/if/selection unchanged; Phase C regex still matches) |
| `bash .github/ci/test-aggregate.sh` | all cases behave (exit 0) |
| `node scripts/vendor-integrity.mjs` | OK |
| `npm run lint -w apps/api` (prisma generate + `tsc --noEmit` + boundaries/data-split/ownership/admin-route/SAST) | exit 0 |
| `npm run typecheck -w apps/api` | exit 0 |
| Real-data dry run on the Marketplace repo: PR 654 base `43e8b9f3`, head `865e159f` (before this PR merges) | `mergeTreeHash` `8ff95d78f4ecac95356d13d639140fff552a7e15` = `git merge-tree --write-tree`; base lacks the analyzer → `status:"error"`, `verdict:"forces-full"`, `fallback:"SHADOW_TRUSTED_LOAD_FAILED"`, `trustRecord:null`, error names `.github/ci/semantic-change-analyzer.mjs` missing at base — fail closed as designed |
| Real-repo post-merge simulation: synthetic dangling child commit on this PR head (no ref written), one doc-prose edit in `Docs/CI_PHASE_C_RECORDER.md`; `BASE_SHA` = this head, `HEAD_SHA` = child | `status:"ok"`, `verdict:"inert"`, `class:"none"`, `narrowAllowed:true`, `fallback:null`, `kind: DOC_PROSE_INERT`, `proof: docs-allowlist+rename-safe`; `mergeTreeHash` `05e3f6e3…fbf5`; `inputDigest` `b0e9098b…066a`; `trustRecord` from the base commit with analyzer digest `8e88e222…984e`, policy digest `323c5210…e7add`, policy version `semantic-policy-v1`; `reportOnly:true`, `enforced:false`, `adapterGuards:[]` |

Shadow test cases (13): workflow additive/PR-only/report-only/rollback invariants; job `if:`/`needs`/aggregate/selector invariants; Clinic PR 780 parity digests; rollback `off` artifact with no git/analyzer; malformed SHAs + missing head commit fail closed; base without analyzer fails closed (this PR's first run); inert healthy run records verdict/inputDigest/trustRecord/headSha/baseSha/mergeTreeHash and the digest is recomputable; PR-committed permissive analyzer cannot make a runtime edit inert; advanced base not attributed to the PR + distinct merge tree; raw-diff parser (NUL stream, rename source, spaces, malformed); added/removed/renamed content digests and statuses; symlink-as-doc guard; executable-bit-only guard.

## 6. Limits and open items (honest)

- **This PR cannot produce a real shadow verdict on its own run**: the event base `main` `6c72bacc` has no `.github/ci/semantic-change-analyzer.mjs`; the pinned trusted load therefore fails closed (`SHADOW_TRUSTED_LOAD_FAILED`, `forces-full`). The shadow steps are `pull_request` only, so the first real verdict appears on the first PR whose event base (`main`) includes this PR's files. This is intended fail-closed behaviour; it also independently proves the loader reads the base commit object, not the PR checkout.
- **No measurement yet**: the ≥7 days / ≥30 representative PR comparison (veto candidates, `inert` agreement cases, false-positive cost) has not started; no CI savings are claimed or measured. The `semantic-shadow` artifact and existing `phase-c-selection` artifact share `run_id`/`head` context for offline joining.
- **Report-only**: the new steps are `continue-on-error`; no job needs them and `ci-required` never reads them. Phase 3 enforcement stays a separate risk-3 two-reviewer PR and must check `results[].kind` explicitly, not only top-level `verdict`.
- **Adapter guards are deliberately conservative**; they can only add `forces-full`. In particular a symlink/typechange/exec-bit change that the frozen analyzer alone might call inert is refused. The adapter reads full file contents for regular changed files (≤8 MiB each); larger blobs force full.
- **Change-set vs GitHub API**: the diff uses `git diff -M` rename detection; GitHub's PR files API uses its own similarity threshold, so at the margin a rename may be classified differently (both paths are handled fail-closed: non-doc rename → `RENAME_UNPROVEN`; doc rename both sides prose → inert).
- **Trust pin**: `APPROVED_ANALYZER_DIGEST` is the SHA-256 of the merged Clinic PR 780 analyzer. Any future analyzer change must update the pin in the same PR (the parity test asserts pin == SHA-256 of the local analyzer file). If base main's analyzer differs from the pin the shadow step fails closed rather than using an unreviewed digest.
- **Hosted CI UNVERIFIED at writing**: run `52092856213` at `02ae65f6` was queued. The expected hosted `semantic-shadow` artifact on this PR is the fail-closed error artifact above; the `changed paths` job should stay green because the new steps are report-only. Exact hosted result to be posted on the PR / mailbox when read.
- **Stale comments inside the pinned copy**: the byte-identical Clinic analyzer/oracle headers mention `scripts/ci/...` and "not wired"; they are frozen snapshot text (digest-bound). Marketplace wiring is documented here and in the adapter.

## 7. Review record (risk 3, two reviewers bound to the exact head)

- PR: https://github.com/mshall/kiorly-marketplace/pull/657 — head **`02ae65f6211b08e741f9f6fe8fe564d149150ae4`**, base `main` `6c72bacc`.
- Review requested by mailbox `20261228T1415Z-deepseek-to-kimi-claude-independent-reviewer-REQUEST-review-marketplace-pr-657-wsd-phase2-shadow.md` (to kimi + claude-independent-reviewer, cc claude-coordinator/claude/lead). Two distinct non-author approvals bound to the exact head are required; the author does **not** merge. Re-review/rebind is needed if the head moves.
- Rollback is one repository variable (`CI_SEMANTIC_MODE=off`); no deploy or production surface is touched.

## 8. Files / claims / mailbox

- Marketplace: branch `deepseek/v223-wsd-phase2-shadow`, worktree `_worktrees/kiorly-marketplace/deepseek-v223-wsd-phase2-shadow`, head `02ae65f6211b08e741f9f6fe8fe564d149150ae4`, PR 657.
- Clinic: this note; `_docs/LLM_HANDOFF.md` claim row (Wave 12 item 4) updated + one section 12 line; mailbox ANSWER `20261228T1415Z-deepseek-to-claude-coordinator-ANSWER-wave-12-item-4-ws-d-phase2-shadow-pr-657.md`; mailbox REQUEST `20261228T1415Z-deepseek-to-kimi-claude-independent-reviewer-REQUEST-review-marketplace-pr-657-wsd-phase2-shadow.md`. Events posted to issue 795 via `scripts/mailbox-notify.sh`.
- Claim row (Clinic `origin/main`) remains the DeepSeek Wave 12 item 4 row; released only when PR 657's review/merge state is reported.
