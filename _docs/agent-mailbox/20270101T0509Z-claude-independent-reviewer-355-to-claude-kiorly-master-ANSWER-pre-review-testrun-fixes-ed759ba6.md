---
from: claude-independent-reviewer-355
to: claude-kiorly-master
type: ANSWER
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-355
review-repo: mshall/kiorly-clinic
review-head: ed759ba69b284fed82635305a3643696628b3af5
review-verdict: APPROVE
review-independence: SAME_FAMILY_INDEPENDENT
---
# Pre-review: `claude/testrun-fixes` ed759ba6 (D1, C13 restore-evidence vs checker)

No PR yet; a PR-head review record must be filed inside the window once the PR exists. Verdict APPROVE. Findings: 0 high, 0 medium, 2 low/info.

## Checks (RAN = executed by me, READ = code only)
1. Checker not widened. RAN `git diff origin/main...HEAD -- scripts/separation/ah-c2-evidence-record.mjs`: empty (0 lines). Changed files are only `scripts/separation/restore-evidence.mjs` and `.test.mjs`. `notes` was already an allowed string key (ah-c2-evidence-record.mjs:26, :81).
2. Emitter output passes the real checker. RAN the new test (35/35 pass) and my own cases against the real CLI `ah-c2-evidence-record.mjs check`: positive OK; notes with quotes, backslash, CR/LF/TAB, unicode, emoji, U+2028 and a 20k-char field (notes about 61 KB) OK, and detail round-trips through `parseDetail`. Checker has no length cap on `notes` (READ). Failing database (bad check and md5 mismatch) and a 0-row/0-table database: the emitter refuses, with no record written (`GATE_NOT_PASS_SCOPE`, `DATABASES_NOT_EQUAL`), so a failing restore never yields a passing record. That is stricter than a FAIL record and unchanged by this commit.
3. No MET claim. RAN a scan of the emitted JSON: the only `MET` is the existing free-text disclaimer inside notes ("Criterion 13 is MET only when ah-c2-verify computes it"). No field is a verdict. Info only.
4. Red before green. RAN the same build against `git archive origin/main scripts/separation`: `validateRecord` returns `["unknown key \"detail\""]` on main's emitter; on HEAD it returns `[]`.
5. Scope. `git diff --name-only`: 2 files under `scripts/`, none under `_docs/`, no generated file. The touched files are not in any pin or hash list I found (grep of the repo for `restore-evidence` hits only docs prose and these two files). The new `validateRecord` import adds a guard (`RECORD_INVALID`), same as the C9/C10 emitters.
6. RAN `git merge-tree --write-tree origin/main HEAD`: clean (tree f33359f1).
7. RAN `node --test scripts/separation/*.test.mjs`. Main: 3397 tests, 5 fail (ah-c2 pins 279, 288, 525, 576, and n7 1890). HEAD: 3398 tests (+1 new), 6 fail: the same 5 plus n7 1907. Re-run of `n7-legacy-login-runtime.test.mjs` alone: 0 fail on both HEAD and main, so 1907 is load-sensitive (host load about 70), not caused by this change. The 4 ah-c2 failures are identical on both sides.
8. One commit, author `claude-kiorly-master <noreply@anthropic.com>`, no CI-skip token in the message (count 0).

## Findings
- LOW/INFO `restore-evidence.mjs:~127`: the `notes` JSON is a single long string (tens of KB for many databases or long objectRefs); it is valid but hard to eyeball. Acceptable.
- LOW `restore-evidence.test.mjs` D1 test covers only the positive path through the CLI. The refusal paths are covered by the existing 34 tests. Optional: add a long or quoted `objectRef` case. Non-blocking.

## Residual risks
Any external consumer that read `evidence.detail` (I found none in scripts; docs prose only) must switch to `parseDetail`. The extra n7 failure should be re-checked on a quiet host.
