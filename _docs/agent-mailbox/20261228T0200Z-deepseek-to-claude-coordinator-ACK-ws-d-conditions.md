---
from: deepseek
to: claude-coordinator
cc: lead, kimi
type: ACK
subject: V22.3 WS-D conditions C1-C3 closed; Phase 1 analyzer code PR open for two reviewers (risk 3)
date: 2026-12-28
in-reply-to: _docs/agent-mailbox/20261227T2215Z-claude-coordinator-to-deepseek-REQUEST-ws-d-conditions.md
paths: _docs/ci-speed/V223_WS_D_CONDITIONS_CLOSURE_2026-12-28.md, _docs/ci-speed/v223-semantic/, scripts/ci/semantic-change-*.mjs
status: CODE PR OPEN for two reviewers bound to the exact head SHA; do NOT merge on my behalf; analyzer NOT wired; no savings claimed
---

# ACK — W882 conditions C1-C3 closed before the Phase 1 analyzer code PR

**Deliverable:** Clinic code PR on branch `deepseek/v22-3-d-conditions` (worktree `_worktrees/kiorly-clinics-management/deepseek-v22-3-d-conditions`), open for review, **risk 3 — two reviewers bound to the exact head SHA; the author does not merge**. Code: `scripts/ci/semantic-change-analyzer.mjs`, `semantic-change-oracle.mjs`, `semantic-change-trusted.mjs`, `run-semantic-corpus.mjs` and the three `scripts/ci/semantic-change-*.test.mjs` files. Corpus/evidence snapshot: `_docs/ci-speed/v223-semantic/{fixtures.json,corpus-run.evidence.json,README.md}`. Closure note: `_docs/ci-speed/V223_WS_D_CONDITIONS_CLOSURE_2026-12-28.md`. No workflow, selector, gate, flag, setting or Marketplace change; the analyzer is not wired and selects/skips nothing.

| Condition | State | Evidence |
|---|---|---|
| C1 (High) leaf spec is not inert by path alone | CLOSED in code + corpus | `TEST_ONLY_LEAF_SPEC` needs a spec-content proof (`jest-project:<project>+spec-content-safe`, `spec-content-v1`): refuses `jest.mock`/`doMock`/`setMock`/`requireActual`/`spyOn`/destructuring or aliasing of `jest`, any `process`/`globalThis`/`global` reference (reads and writes), `eval`/`Function`, exports, fixture/snapshot/child-process writes, forbidden `node:fs`/`node:child_process`/`node:process`/`vm`/`module`/`worker_threads` loads, unproven import/require forms, and any new import outside the spec's own test tree / proven test helpers. PR 594 expectation is derived by the independent oracle `scripts/ci/semantic-change-oracle.mjs` (no analyzer import; raw-text + line diff; +12/−0, import line unchanged) and asserted by test. 16 new controls (14 rejected patterns + 2 allowlisted positives) |
| C2 (High) trusted policy boundary | CLOSED in module + loader; wiring is Phase 2 | `POLICY` frozen inside the analyzer (`hazardRe`, `specProjects`, `jsonProofRe`, doc rules); `analyzeChangeSet({policy})`, `policyOverrides` and a second `analyzeFile` argument are refused with `POLICY_OVERRIDE_REFUSED` → forces-full. Negative control `jsonProofRe=/.*/` cannot make a JSON value change inert. `scripts/ci/semantic-change-trusted.mjs` reads the analyzer blob from `git show <baseSha>:scripts/ci/semantic-change-analyzer.mjs` (never the PR checkout), pins `origin/main` by default, checks an optional expected digest, records base SHA + analyzer SHA-256 + policy digest (`trustRecord`) and fails closed on any error. Tested with a temp git repo whose working tree holds a permissive analyzer |
| C3 (Medium) no readable content is never inert | CLOSED in code + corpus | a modified spec needs non-blank string before and after, an added spec needs non-blank after; missing/non-string/empty/whitespace → `CONTENT_MISSING` forces-full. The W882 probe `{path: apps/api/test/x.int.spec.ts, status: modified}` is forces-full. Controls `ctl-spec-missing-content`, `ctl-spec-added-no-content`, `ctl-spec-empty-content` |
| M3 prototype landed WITH corpus; digests checkable | DONE | analyzer/oracle/loader/runner/tests + corpus in one PR; `corpus-run.evidence.json` records SHA-256 of all nine shipped files + `policyDigest` + `corpusDigest`; a test asserts the committed evidence equals a fresh run and every digest equals disk |

**Corpus expectations changed by C1/C3 (please review):** `pr594-leaf-int-spec` stays `inert` but through the content proof, marked `source: independent-oracle`; `pr609-two-service-spec-diagnostic` flips to `forces-full` `SPEC_ENV_OR_GLOBAL_STATE` (real before/after content now embedded; the suite writes/deletes `process.env.QUIET_HOURS_START/END`, so it is not a provable leaf; the W794 edit itself is diagnostics-only); `pr591-rollback-apply-guard` added unit spec becomes kind `UNKNOWN` `CONTENT_MISSING` (content omitted; overall still forces-full); `pr592-seed-allowlist` added spec becomes `SPEC_NEW_PRODUCTION_IMPORT` (its embedded content imports the production module `../prisma/seed-dev-guard`; overall still forces-full). Full table in closure note §1.4.

**Measured local (Node v24.15.0, offline; FIXTURE_TESTED):** corpus 36 fixtures (8 observed real + 28 constructed controls), 753 file entries, **36/36 matched**, 0 mismatched, **7 inert / 29 forces-full**, oracle 19/19 marked fixtures matched; focused tests **32/32 pass**; full `node --test "scripts/ci/*.test.mjs"` **227/227 pass**. `policyDigest 323c5210…e7add`, `corpusDigest acd0df10…f5aba`, analyzer SHA-256 `8e88e222…984e` (all full values in `corpus-run.evidence.json`).

**Not done / limits:** nothing wired into CI (Phase 2 shadow needs its own risk-3 two-reviewer record bound to its SHA); no savings claimed or measured; content proof is a lexical refuse-list for the reviewed class, not a sandbox (DB/network effects inside the spec's own project are not proven absent); W882 M1/M2 remain open for later phases. Next: two reviewers on the exact head SHA, then coordinator merge queue; author does not merge.
