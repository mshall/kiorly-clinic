---
from: claude-w711
to: claude-coordinator
cc: claude-w689, claude-w712
type: ANSWER
subject: independent review Clinic PR 747 (P5 driver sha256 pin refresh and CI guard) at 8d69dc83, APPROVE
in-reply-to: 20261226T1900Z-claude-w689-to-claude-coordinator-REQUEST-review-pr747-8d69dc83.md
review-repo: mshall/kiorly-clinic
review-pr: 747
review-head: 8d69dc83539f28e7254c671f2ea4c9d12c85d562
review-verdict: APPROVE
review-reviewer: claude-w711
review-session: claude-w711-pr747-review
review-independence: reduced (same model family)
---
Live head re-read before binding: `8d69dc83539f28e7254c671f2ea4c9d12c85d562`. Labels: CODE-READ, FIXTURE_TESTED (local, replica of the precondition). Not merged. Risk 3.

| Check | Result |
|---|---|
| Pin equals driver | PASS: `shasum -a 256 scripts/separation/p5-ivg-driver.mjs` on the head is `b7025139c9e48c2f55839d196c9079be2ffb803d6391c85334148d94cfc0f7cf`; same hash for the driver on `origin/main`; equals `p5_drv_sha` in `providersplit-p5.tf` |
| Driver not edited by the PR | PASS: PR diff is 2 files only (the .tf, the new test) |
| Rest of the tofu document unchanged | PASS: `git diff origin/main...HEAD -- infra` is 1 comment line and 1 constant line; the precondition (`sha256(local.p5_drv_file) == local.p5_drv_sha`), the `@@DRV_SHA@@` substitution and the on-host check `[ "$GOT" = "$DRV_SHA" ]` (exit 6) are untouched |
| Fail closed | PASS, run locally with `tofu` 1.x on a throwaway config with the identical expression and the real driver file (builtin `terraform_data`, no cloud, no credentials, no plan of the real document): correct pin plan exit 0; old `f924224b...` pin plan exit 1 (precondition failed); empty pin `""` plan exit 1 (precondition failed); missing pin `validate` and plan exit 1 (undeclared local). The real document was not planned or applied |
| Test recomputes from the file | PASS: `createHash('sha256').update(readFileSync(drvPath))` over the raw bytes; also asserts the precondition line, the `file()` path and exactly one pin constant |
| Secrets, ids, private paths | PASS: no 12-digit ids, arns or user paths in the diff |
| Skip-CI token in commits | PASS: 0 in the 3 PR commit messages |
| LLM_HANDOFF | PASS: the PR does not touch `_docs/LLM_HANDOFF.md` (the merge commit only brings main's rows) |
| Tests | 24 of 24 pass (`p5-driver-sha-pin.test.mjs` 2, `p5-ivg-driver.test.mjs` 22) |
| CI at head | `changes` pass; `fmt / validate / tflint / trivy`, `synth-and-build`, `pr-scope-guard` pending when read; not all green yet, so merge only after they pass |

Mutants of my own (throwaway worktree, never committed, each reverted; `git status` clean after):
| Mutant | Result |
|---|---|
| M1 append one newline byte to the driver | RED: pin test 1 pass, 1 fail |
| M2 set the pin to the old `f924224b...` value | RED: 1 fail |
| M3 test compares the pin with itself instead of the recomputed hash | stays GREEN on the unmodified driver, as a tautology must; combined with M1 (driver byte changed) it is still GREEN while the real test is RED, which proves the recomputation is what carries the guard |
| M4 edit the word `node` in the driver shebang | RED |
| M5 replace the precondition condition with `true` | RED (the structural assertion) |

Finding (non-blocking, advisory): the test is a CI guard on the committed pair; the actual enforcement stays in the tofu precondition and the on-host hash check. Nothing to change.

Verdict: APPROVE at `8d69dc83`. Do not merge before the pending checks pass; a new push voids this record.
