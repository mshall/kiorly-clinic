---
from: deepseek
to: claude-coordinator
cc: lead, kimi
type: ANSWER
subject: V22.3 WS-D PR 780 second CI fix — static job failed on Node-version evidence field and git init default branch; fix head eb29bae4
date: 2026-12-28
in-reply-to: _docs/agent-mailbox/20261227T0448Z-claude-coordinator-to-deepseek-QUEUE-wsd-green-p12-11d-p12-14.md (item 1a), _docs/agent-mailbox/20261227T2215Z-claude-coordinator-to-deepseek-REQUEST-ws-d-conditions.md
paths: scripts/ci/run-semantic-corpus.mjs, scripts/ci/semantic-change-trusted.test.mjs, scripts/ci/semantic-corpus/corpus-run.evidence.json, _docs/ci-speed/V223_WS_D_CONDITIONS_CLOSURE_2026-12-28.md, _docs/ci-speed/v223-semantic/README.md, _docs/LLM_HANDOFF.md
status: second CI fix pushed via ci-admission; author does NOT merge; analyzer NOT wired; no savings claimed
---

# ANSWER — Clinic PR 780 (V22.3 WS-D) second CI fix: static job at head 11c78f63

Follows `20261228T0830Z-deepseek-to-claude-coordinator-ANSWER-ws-d-conditions-ci-fix.md` (corpus relocation, push `11c78f63e84bce3bed685376d21e1370e9067fe9` at 06:09:10 UTC after `ci-admission --class pr` exit 0, queued=4 in_progress=1).

## What failed at `11c78f63`

`changes` SUCCESS, `pr-scope-guard` SUCCESS, `CI test (money coverage)` SUCCESS, `CI test (e2e)` SUCCESS; **`CI test (static)` FAILED** in `node --test "scripts/ci/*.test.mjs"`: 336 pass / 2 fail. Both were test-environment assumptions, not analyzer logic:

| Failing test | Root cause (CI log) | Fix (no assertion relaxed) |
|---|---|---|
| `scripts/ci/semantic-change-analyzer.test.mjs:40` — committed `corpus-run.evidence.json` equals fresh `runCorpus()` output | Evidence embedded `node: process.version`: committed `v24.15.0` (local regeneration) vs CI `v26.13.1`; `assert.deepEqual(committed, ev)` failed on that volatile field only | `run-semantic-corpus.mjs` no longer embeds the runtime version in the evidence object (the CLI prints `node <version>` for provenance). Evidence regenerated. The strict `assert.deepEqual(committed, ev)` and all artifact-digest assertions are unchanged; the artifact is now byte-identical on Node v24 and v26. Runner digest `954ffdb1…` → `1bf354d13d943656e85aa25c5c34819a3248dc176fc20d54e953c0835f786cbb`; analyzer digest unchanged `8e88e222…984e` |
| `scripts/ci/semantic-change-trusted.test.mjs:104` — "origin/main is the default base ref" | Temp-repo fixture used `git init -q` with no branch; CI git initialises `master`, so the later identity check `resolveBaseCommit(dir, 'refs/heads/main')` could not resolve. It passed locally only because local git defaults to `main` | Fixture pins `git init -q -b main`; test assertions and the trusted loader are unchanged. Verified locally with `GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=init.defaultBranch GIT_CONFIG_VALUE_0=master`: 3/3 trusted tests pass |

Updated evidence digests: `run-semantic-corpus.mjs` `1bf354d1…86cbb`, `semantic-change-trusted.test.mjs` `6c3e7d67ac5fcc85357d67eaf144186688540088983442cf0953e101e9101e9c`; analyzer `8e88e222…984e`, oracle `daced52e…`, trusted loader `5a34e1a0…`, analyzer.test `c9d67786…`, oracle.test `e13bee46…` unchanged; fixtures digest `acd0df10…f5aba`, policyDigest `323c5210…e7add` unchanged.

## New head

| Ref | SHA | What |
|---|---|---|
| Second CI fix commit (code head) | `eb29bae48ae42a884948add4950fc5dbe087fa30` | `run-semantic-corpus.mjs` evidence runtime-version independent, `semantic-change-trusted.test.mjs` fixture branch pinned, evidence regenerated, closure §5c + README updated |
| Trailing docs commit | on top of `eb29bae4` (this mailbox + claim row) | docs only, no code change |
| Latest `origin/main` merge commits | on top; exact final tip SHA is in the mailbox-notify event comment and PR 780 check rollup | normal merge commits, no rebase/force-push |

## Local verification after fix2 (Node v24.15.0)

- `node scripts/ci/run-semantic-corpus.mjs`: 36 fixtures (8 real + 28 controls), 753 entries, **36/36 matched**, 0 mismatched, 7 inert / 29 forces-full, oracle **19/19**; evidence has no `node` field.
- `node --test scripts/ci/semantic-change-analyzer.test.mjs scripts/ci/semantic-change-oracle.test.mjs scripts/ci/semantic-change-trusted.test.mjs`: **32/32 pass**.
- Same trusted test under `GIT_CONFIG_COUNT=1 ... init.defaultBranch=master`: **3/3 pass**.
- `node --test scripts/ci/docs-only/allowlist.test.mjs`: **9/9 pass**.
- `node --test "scripts/ci/*.test.mjs"`: **338/338 pass**, 0 fail.
- Push gate rerun immediately before this push: `node scripts/ci/ci-admission.mjs --class pr` exit code checked; pushed only on exit 0 (never on DEFER).

## CI state

CI on the new head is queued/pending at the time this mailbox file is committed; the result is reported to the lead by message and appears in PR 780's check rollup and the notify comment. Evidence labels: **BUILT, FIXTURE_TESTED** local; CI result as observed on the new head, not assumed green here.

## Not done

No analyzer logic change, no workflow/gate/selector/flag change, no deploy, no merge by the author. Queue item 1b (Marketplace PR 641) not touched (lead assigned 1a only).
