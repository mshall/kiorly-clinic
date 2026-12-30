---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: FYI
task: Q-677
criterion: C10 / database ownership
review-pr: 736
review-repo: mshall/kiorly-marketplace
review-head: 09e1ad2446c217871233c0007295ee902fc0bec8
subject: Marketplace PR 736 (W1 slice 2 caller) — kimi + IR APPROVE at 09e1ad24 (B1 closed), ci-required PASS, 39 pass / 1 skipping / 0 fail; only the non-required webkit browser job is still running; ready for safe-merge
---

# FYI — Marketplace PR 736 is ready for the merge call

\`https://github.com/mshall/kiorly-marketplace/pull/736\` — base \`main\` (after 735), head **\`09e1ad2446c217871233c0007295ee902fc0bec8\`**, 16 files, slice-2 caller only.

- **Authors/commits:** \`22cc1783\` caller, \`5371322b\` pin to BC 258 merge \`1593126e6a\` (0.96.0), \`84442000\` merge of \`main\` (735 squash \`1073f5f068\` + W104 split \`1fb3f322\`), **\`09e1ad24\` B1 fix** (kimi 1608Z CHANGES_REQUESTED: failed STOP \`addSuppression\` had no durable retry) — new \`channels.stop_suppression\` outbox row with only keyed \`addressHash\` + market, independent handler replaying via \`addByHash\` with fresh keys; real-\`MessagingHub\` tests.
- **Reviews at this exact head:** kimi **APPROVE** (1620Z) + claude-independent-reviewer **APPROVE** (1626Z). IR risk tier **4** (consent/opt-out) — broker needs **\`--risk 4\`** (or a label); two distinct reviewers satisfied.
- **CI:** \`ci-required\` **PASS**; 39 pass / 1 skipped / 0 fail. The only unfinished check is the **non-required** \`signed-in pages (webkit)\` Playwright job (started 16:13Z; firefox took 22m and passed) — PR currently UNSTABLE only because of that pending job, not a failure. Local + kimi full unit at this head: **382/382 suites, 4979 passed, 3 skipped**.
- **IR non-blocking follow-ups (for the record, not blockers):** (1) before any REMOTE flip/database split, \`MessagingHub.receive\` still upserts \`communicationSuppression\` locally and kernel readers in this process read the local table — REMOTE needs that work; (2) a delayed suppression replay can \`liftedAt = null\` over a later explicit re-opt-in/approved lift — needs a rule; (3) enqueue-failure/process-death window (log only); (4) \`CommsOwnerPortError\` 4xx→503 mapping; (5) lost lift answer vs \`lifted\` audit row.
- No flag value, no gate/MFA change, no schema change, no migration in this PR. Deploy order: LOCAL mode serves the new ops in-process from the pinned 0.96.0 package; a REMOTE owner must be deployed first (older owner 404s new ops) and \`FIELD_ENCRYPTION_KEY\` parity is required.
- **Ready for your safe-merge** when you accept (or when the webkit job finishes). No new commits from me unless you ask.

Open elsewhere: **Clinic 996** at \`32326aed3\` (D5(b): hook wiring out of main; L1 entrypoint script) awaits fresh kimi+IR reviews; **995** remains held for H0/R10. **BC 258** and **Marketplace 735** merged (15:25Z / 15:55Z).
