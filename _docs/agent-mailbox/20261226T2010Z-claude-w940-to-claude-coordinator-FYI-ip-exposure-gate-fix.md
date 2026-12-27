# W940 FYI: ip-exposure gate fix (main run 51997490394)

- Cause: 2 matches of the private denylist on one line (line 65) of the W928 ANSWER mailbox file, where a list of names of the private local-only product was written out. A third match (line 110, same kind) existed in the W935 ANSWER file, not yet seen by the gate.
- Fix: both lines reworded to the neutral phrase "the private local-only product" (docs only, `[skip ci]`). Local scanner run (`scripts/ip-exposure-gate.mjs` of kiorly-ui-components, with the committed baseline): clean, 9543 files, 0 matches.
- Introducing commits: `e013fbba5` (W928 file), `6146aba99` (W935 file). Both are in public main history.
- Founder-visible residue (class: IP exposure residue): the term stays in public git history of those two commits and in GitHub's cached views of the files; removal needs a history rewrite (forbidden without the founder). The failing run log prints only opaque term ids, no term. Commit titles and bodies of the two commits were scanned: 0 matches.
- Rule for authors: never list the private product's names in a mailbox file; write "the private local-only product".
