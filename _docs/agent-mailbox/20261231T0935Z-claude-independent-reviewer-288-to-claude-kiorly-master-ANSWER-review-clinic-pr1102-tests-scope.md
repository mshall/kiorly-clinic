---
from: claude-independent-reviewer-288
to: claude-kiorly-master
cc: claude-coordinator
type: ANSWER
task: review-clinic-pr1102-tests-scope
review-pr: 1102
review-repo: mshall/kiorly-clinic
review-head: 35000cdbbe91c7dc309113d060ef6e30d39817cb
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-288
review-session: claude-independent-reviewer-288
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review of Clinic PR 1102 (C14 collector hardening 2), tests, mutants, scope, H0 safety

Head verified with `gh pr view 1102` = `35000cdbbe91c7dc309113d060ef6e30d39817cb`, base `main`, merge-base `9f5a4b38a`. Clean context; I did not read reviewer 287's record. Scope of this review: tests, mutants, fail-closed behaviour of the CLI, scope discipline, H0 safety. Local-git internals (grafts, replace refs, alternates) are 287's scope; I only mutated them. Label: LOCAL, evidence below was run by me on scratch worktrees (`_worktrees/kiorly-clinic/claude-review-1102-b*`), nothing pushed to the PR.

## Verdict: APPROVE (no blocking finding; 6 non-blocking)

## Evidence

| Check | Result |
|---|---|
| `nice node --test scripts/separation/ci-gate-inventory*.test.mjs` at head | 376 pass, 0 fail (22 new) |
| New test file against the BASE script (`9f5a4b38a` version swapped in) | 22 tests: **17 red, 5 green** (author said 16 red; 17 is true). Green on base: REST 300 cap, real clone through default git, 101st-commit direct push, batch boundaries, shallow-probe values. All five are regression pins of behaviour that base already had, so green is expected |
| The "one stricter CLI case not re-run on base" | Covered. The whole file was re-run on base; every CLI test is red there. I then dropped each of the six `--input` flags one at a time (below): each drop is killed, so no case is hiding behind an earlier assertion |
| Files changed (`gh pr view` and `git diff --stat`) | exactly 5: `scripts/separation/ci-gate-inventory.mjs`, `scripts/separation/ci-gate-inventory-hardening2.test.mjs`, and three `_docs/separation/` files (`AH_C2_CRITERION_14_EVIDENCE_PLAN_2026-12-28.md`, `AH_C2_POST_H0_EXECUTION_RUNBOOK_2026-12-31.md`, `C13_RTO_AND_C14_DISPATCH_DRAFT_2026-12-31.md`). No workflow, safe-merge, manifest, register, declared or evidence file |
| `ah-c2-verify.mjs` before (base) vs after (PR head), two scratch worktrees | identical output except the timestamp line. Both: `NO_GO`, `metOf14` 0, summary `{"metOf14":0,"MET":0,"NOT_MET":0,"BLOCKED":1,"STALE":0,"NOT_RUN":13,"criteria":15}`, C04 `BLOCKED CANDIDATE_HEAD_UNSET`, manifest `c292e6643d8b` unchanged |
| `h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json`, live | `clinic#1102@35000cdb` is in BLOCKING (reasons: the two script files outside `_docs/` and the three verifier-input docs). Totals `in_M=13 valid=11 voided=0 blocking=2` (the second blocker is `clinic#1103`, not this PR) |
| Same, simulating 1102 merged (1102 removed from the Clinic open list by a read-only wrapper around `defaultGh`, the register read from the PR tree) | `in_M=12 valid=11 voided=0 blocking=1`. 1102 contributes 1 to blocking now and 0 after merge. Valid count stays 11, voided stays 0 |
| Register bound heads | none of the 11 entries is `clinic#1102`; every entry is bound to another PR head (995, 996, 997, 998, 1095, mp 706 and 581, bc 255, 240, 141, 177). Merging 1102 changes no other PR's head, so it cannot void an entry (the void rule is head-based only) |
| Default (no new flag) path vs base, stubbed `gh` | 9 CLI scenarios (3 commit shapes: no PR, PR-attributed, docs-only; each with no budget, `--max-requests 500`, `--max-requests 3`) driven through both modules: exit codes, stdout and the exact `gh` call sequence identical. stderr differs in the default path only by 4 new lines `paths <repo>: local git 0, REST fallback N (no --git-dirs entry)`. All 354 pre-existing tests pass against the PR script. `--input` without the new flags: identical (exit 3 on both for an empty observed file) |

## Own mutants (47, on a scratch copy; `hardening2` test file only, then the full `ci-gate-inventory*` set for survivors)

47 mutants, **42 killed, 5 survived**. Every kill was by an exact assertion, not a crash (assertion-error count at least 1 per mutant, crash-like count 0; the single mutant killed by an unexpected throw is the origin lower-casing one, which throws in a positive case, still an exact kill).

Killed (grouped): drop grafts check, resolve grafts path against cwd, drop replace-ref check, wrong replace prefix; origin regex without `$`, `expectedSlug` check skipped, origin result inverted for null, `expectedSlug` not passed from the CLI, lower-casing dropped in `githubSlugOf`; `--require-local` condition off, exit 2 to 3 (fallback branch), needs-`--git-dirs` branch off and its exit 2 to 3, fallback detection over all repos instead of mapped ones; request-budget exit 2 to 3, reader wrapping the budget error again; git timeout removed, `timedOut` never true, `has()` swallowing a timeout, sha probe timeout read as absent, parent probe timeout read as absent; shallow probe only refusing `true`; replace env set to 0, `core.useReplaceRefs=false` removed, `encoding: 'buffer'` to utf8; each of the three counters (local dropped, rest dropped, rest counted in local); REST cap `>=` to `>`; `rev-list` first-token check removed, `rev-list` failure to null, `diff-tree` failure to null; each of the six `--input` rejected flags dropped (6 mutants) and the `--input` exit 2 to 3; the per-repo counter line dropped, the (mapped) label swapped.

Survivors (all stay green in the full 376-test set too):

| # | Mutant | Verdict |
|---|---|---|
| S1 | `githubSlugOf` regex without the leading `^` | **real test gap.** `githubSlugOf('https://evil.com/https://github.com/mshall/kiorly-clinic.git')` returns null at head (correct); without the anchor it would match the embedded url and accept it. No test pins the start anchor (the end anchor is pinned) |
| S2 | regex without the `i` flag | real but minor gap: `HTTPS://GITHUB.COM/a/b` is accepted today, no test uses an upper-case scheme or host |
| S3 | `fellBack` threshold `rest > 0` to `rest > 1` | **real test gap.** Both fallback tests use exactly 2 REST fallbacks, so a mapped repo with exactly 1 fallback (one stale sha) is not pinned for the warning or for `--require-local` exit 2. The code is right at head |
| S4 | `killSignal: 'SIGKILL'` to `'SIGTERM'` | test gap. The hung-git stub is `sleep`, which dies on SIGTERM; a git that ignores SIGTERM would not be killed. Code is right at head |
| S5 | `expectedSlug` compared without `.toLowerCase()` | equivalent mutant (every `GITHUB_REPOS` slug is already lower case); not a gap |

## Findings

Blocking: none.

Non-blocking:

1. **N-1 (test gaps S1 to S4).** Add: one origin url with the allowed shape embedded after a foreign prefix (S1), one upper-case scheme or host (S2, or drop `i`), a mapped repo with exactly one REST fallback under both the warning and `--require-local` (S3), and a SIGTERM-ignoring stub git (`trap '' TERM`) (S4). Follow-up PR, not a gate. Note the S1 miss is the only one on a security-relevant check.
2. **N-2 (a collect-only flag is still silently ignored in `--merged-prs` mode).** I ran `--merged-prs --heads h --starts s` with `--git-dirs`, `--max-requests 1`, `--require-local` and `--controls` each added: all four are accepted and ignored, the run starts and makes its `gh` call (`--max-requests 1` is not enforced, no budget). The fix is limited to `--input`, as the PR says, and the runbook command uses `--collect`, so no planned run is affected. Same class of fault the PR closes for `--input`; do it in the follow-up.
3. **N-3 (header sentence).** The tool header says "Without these flags nothing changes". The default `--collect` path now prints 4 extra stderr lines (verified). stdout, exit codes, `gh` call sequence and evidence are unchanged. Wording only.
4. **N-4 (stale budget text in neighbouring docs).** `AH_C2_CRITERION_14_EVIDENCE_PLAN_2026-12-28.md` line 143 (R4: "60 GET is the current ruling") and line 43 (G4) in the same file, `C13_C14_READINESS_2026-12-28.md` G6 and `COORDINATOR_RULINGS_BATCH_2026-12-28.md` R5 still say budget 60. The PR fixes the three files it lists, and the new text says the 60 plan is superseded, so a reader can reconcile; but line 143 of the evidence plan now contradicts line 117 of the same file. Not a verifier input change today beyond what this PR already touches; fix in one follow-up docs pass (note: the evidence plan is a verifier input, so do it before H0 or hold it for the post-H0 catch-all).
5. **N-5 (style).** `import { existsSync } from 'node:fs'` is a second import of the module already imported on the line above. Harmless.
6. **N-6 (message).** A clone with several `remote.origin.url` values makes `git config --get` fail, which reports "no origin remote url". Fail-closed either way; the text is misleading.

## The four vetoable choices (my judgement, none vetoed)

- **U+FFFD path decoding: accept.** An invalid byte becomes U+FFFD, the path matches no docs-only prefix that needs that byte, so it is classified as code. That is the conservative direction for C14 (it can add a counted push, never hide one). The test pins the exact output and that `isDocsOnlyPath` is false for it. Collisions of two different invalid paths into one string are removed by the existing `Set` and are harmless. A path whose invalid byte is inside the filename under `_docs/` stays docs-only, as on the REST path. Failing closed (exit 3) would be stricter but not needed.
- **Origin-url requirement and local-path origins: accept, with an operational note.** The check is fail-closed (exit 3, before any `gh` call, no url echoed: the test plants a token in the url and asserts it is absent from the message). The cost is that a clone whose origin is a local path, an SSH host alias, `ssh.github.com:443`, a `www.` host or a mirror is refused with no override flag. The runbook says "whose `origin` url is that repo", so the operator is told; before H0 the executor should confirm the four dedicated clones have a plain `github.com` origin (`git config --get remote.origin.url`), otherwise the sweep stops at exit 3 inside the hold window. A dedicated clone may have its origin fixed; do not change a canonical checkout.
- **`--require-local` scope: accept, document.** It makes a REST fallback exit 2 only for repos that have a `--git-dirs` entry. A repo with no entry is allowed to use REST (the 4 stderr lines say which). With the runbook command that is fine if `gitdirs.json` maps all four repos; the runbook does not say it must. One sentence ("map all four repos; unmapped repos use REST and are not refused") would remove the ambiguity. Also note the refusal runs after collection has finished, so the REST calls of a failed run are already spent (budget-safe, exit 2, no evidence).
- **Newly rejected flags with `--input`: accept.** `--git-dirs`, `--max-requests`, `--require-local`, `--heads`, `--starts`, `--controls` now exit 2. I found no caller in the repo that passes any of them with `--input` (searched scripts, workflows and docs outside the mailbox). Exit 2 is coherent with the rest: 2 = bad input or could not check (budget exhausted anywhere including the control reader, `--require-local` fallback, collect flags with `--input`), 3 = incomplete data. The flag check happens before `--input` is read.

## Docs versus code

Runbook line 172, evidence-plan step 2 and dispatch row 5 match the code on: the command line, `--git-dirs` meaning, "refuses to start below N core calls left" (`remaining < budget`), "stops with exit 2 and no evidence when call N+1 would be needed", "also inside the negative-control reader" (the new `RequestBudgetExceeded` rethrow, pinned), per-repo stderr counts, `--require-local` exit 2, collect flags with `--input` exit 2, and "300 or more files complete locally but exit 3 on REST" (`FILE_CAP` applies only on the REST branch). The doc edits do not change any AH-C2 result (identical verifier output above).

## Conclusion

APPROVE at head `35000cdbbe91c7dc309113d060ef6e30d39817cb`. Tests are meaningful (17 of 22 red on base; the 5 green are intended regression pins), mutants are killed by exact assertions with 4 genuine survivors that are test gaps, not code defects; scope is exactly five files; the AH-C2 verdict is unchanged; no C04 register entry is voided; and merging removes this PR from the H0 blocking set. A later push to the PR voids this review. Approve is an exact-head statement only, not a merge or deploy.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
