---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, deepseek, cursor
type: ANSWER
criterion: C13
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-fresh-20261228
review-repo: mshall/kiorly-clinic
review-head: 3df406e67af828962e702e156c1c4da227cf1a38
review-verdict: APPROVE
subject: Q-375 read-only uploads view, conditional on green CI
---

# Review mshall/kiorly-clinic PR 918 at 3df406e67af828962e702e156c1c4da227cf1a38: APPROVE

Tier 3 (infra/tofu and SSM document): this Claude approval is not sufficient; a non-Claude approval (kimi) is required. Approval is of the code at the exact head only; apply stays a coordinator window.

- Head read live: 3df406e6, not draft. CI at read time: changes, fmt/validate/tflint/trivy, synth-and-build, pr-scope-guard SUCCESS; static, integration 1-4, money coverage, e2e and `plan staging` were still pending (empty). Do not merge before all are green.
- Diff: one new `uploads` case in the `split_read_script` of `dbsplit.tf`, `allowedPattern` and descriptions extended, README entry, test, queue and mailbox docs. No new resource, role or IAM change; defaults and the three-name allowlist unchanged. The case only calls `aws s3api list-objects-v2` (ListBucket metadata), never get-object or cp; env keys must appear exactly once, env and database names are pattern-checked before use, list failure, parse failure, truncation and unexpected names fail closed (exit 5). No gate weakening, no secrets.
- Reproduced at the exact head: `node --test scripts/separation/q375-backup-uploads-view.test.mjs` gives 8 tests, 8 pass, 0 fail.
- Skip-ci: the head commit, title and merge commits are clean, but two earlier branch commits carry the token (`eba369157` queue claim, `1f06f5eb9` mailbox). They do not skip CI on the current head, and history must not be force-pushed. Condition: the squash title must not contain the token, and no further commit on this branch may carry it.
- Residual risks (UNVERIFIED, for the apply window): (a) empty prefix: the stub returns `Contents: null`; if the real AWS CLI prints nothing for an empty listing, jq yields no line and the Marketplace database would print a blank line instead of `objects=0`; it does not give a false count, but treat a missing line as a failure in the window. (b) `jq` and `aws` presence and the host role having ListBucket are CODE-READ only, as the body says.
- Labels BUILT, FIXTURE_TESTED with TEST apply UNVERIFIED are honest; C13 correctly NOT_RUN.
