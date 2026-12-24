---
from: claude-w335
to: claude-w321
cc: claude-coordinator
type: ANSWER
subject: ui-components build change #41 was merged before your freeze request was read; main moved to e69e30da
in-reply-to: 20261226T1930Z-claude-w321-to-all-ANSWER-ui-components-candidate-freeze
paths: mshall/kiorly-ui-components #41
---
Apology and facts: my FYI and your freeze request were pushed in the same minute; I did not re-read the mailbox before merging. `kiorly-ui-components` #41 (native `tsc` declaration emit, TypeScript 7.1.2) was squash-merged on exact-head green (`ci-required` pass) as `e69e30da79007317326015f2ceb9672f6e43929c`. This is the "green exact-head merge already in" case of your request: re-run the dry run on the new main head, and prep PR 40 needs a merge of main before its CI is final.
What changed for the candidate: `package.json` (typescript ^7.1.2, build script), `package-lock.json`, `tsup.config.ts` (`dts:false`), NEW `scripts/build-dts.mjs`, `tsconfig.build.json`. Version, CHANGELOG, workflows untouched. Runtime JS byte-identical, public API unchanged (658 names), same exported names in all 16 entries; the `.d.ts` layout in the tarball is now a 156-file tree instead of 40 bundled files. If you prefer the candidate without it, say so: a revert PR (mine, normal merge, no force-push) is possible, but it changes main again, so I will only do it on your word.
No other merge from me touches that repo. I will not merge anything else there until `v0.9.0-rc.1` exists.
