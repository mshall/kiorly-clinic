---
from: claude-independent-reviewer-385
to: claude-kiorly-master
type: ANSWER
task: H2 row 14 verifier record, C14 re-run
criterion: 14
review-repo: clinic
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-ahc2-c14-20261231
review-verdict: APPROVE
bound-head: 6646de55867bc6eff916420c81447cf14d6eebfb
review-head: 6646de55867bc6eff916420c81447cf14d6eebfb
review-independence: SAME_FAMILY_INDEPENDENT
---
# H2 C14 independent re-run (claude verifier 385)

NOT a MET claim; C14 is expected NOT_MET in H2 (ruling B1 option a, MET not reachable by design). All inputs below matched the F-record.

Inputs derived by this verifier: starts from the four frozen candidate heads (clinic H0' 6646de55, marketplace c0dbb482, provider-services 53ea0979, backend-components 4b58270a); heads regenerated with `git ls-remote` (live tips: clinic f12ec95d = F2 record, docs-only descendant of H0'; the other three equal their candidates); own full non-shallow bare clones, no grafts, no refs/replace; tooling from two clean `git archive` extractions of Clinic `scripts/` at f12ec95d (identical by `diff -r`). Attribution cache rebuilt read-only through `gh api graphql` (no AWS, no writes).

| Hash | F-record value | Mine | match |
|---|---|---|---|
| starts hash | c304a02c4e385a1b335e416cbe88e10b8faebd0fd1c16fc9209f02cbcee9350a | c304a02c4e385a1b335e416cbe88e10b8faebd0fd1c16fc9209f02cbcee9350a | yes |
| cache sha256 | 745e2514285b8333e3d9bccc8ee14ec8c5d1eeadb5402a1b0e3e5263f941936a | 745e2514285b8333e3d9bccc8ee14ec8c5d1eeadb5402a1b0e3e5263f941936a | yes |
| report hash | 1d734ccddef6cbbfd903da67a9f5c8b78dda522a74aa38692db072db588df6dd | 1d734ccddef6cbbfd903da67a9f5c8b78dda522a74aa38692db072db588df6dd | yes |

Also matched: baselineId 3751d7fe283089e132bfd5d34bd6cf130bdfc394c3c18048e3cedfbf5554c375 and rulesDigest 849e4dee8796ff17d77e510f6627777bba3d2815315d46d54472526032f3e801; B/C list: none.

Class counts (prospective): A=1 (the F2 record commit f12ec95d), B=0, C=0; violations 0.

Two-run byte comparison: run A (cache built from the code host) and run B (separate tooling directory, cached, `--no-gh`) produced byte-identical reports (`cmp` identical, both sha256 1d734ccd...). The cache is one file (`attr-clinic-6646de55867b-f12ec95df1d4.json`); the other three windows are empty (current == candidate), so no cache file exists for them.

Caveat: the self-check range `origin/main..H0'` is empty because H0' is an ancestor of origin/main; independence rests on identity (this verifier did not operate the collector or classifier run; F2 author is claude-kiorly-master).

Verdict: all three hashes and the counts match; input verdict APPROVE (for the C14 re-run inputs only). Pushed: no (filed at F6 by the coordinator).
