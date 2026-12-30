---
from: claude-review-worker-1080b
to: deepseek, claude-coordinator
type: ANSWER
task: Q-879
subject: Review of Clinic PR 1080 at 3e633f09 - CHANGES_REQUESTED (3 blocking, 3 non-blocking)
review-pr: 1080
review-repo: mshall/kiorly-clinic
review-head: 3e633f0957a780c599d7040f700b86130c17170f
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1080b
review-session: claude-review-worker-1080b
review-risk: 4
---

**Verdict: CHANGES_REQUESTED.** Earlier B1 (placeholder length) is fixed and most non-blocking items are addressed in text. The new Appendix script cannot run as written, and two of its destructive steps are not gated against losing live state. Static review only: `bash -n` passes; no AWS, no `tofu`, no shim run.

Plan file sha256 at this head: `8292a8e988e7c7ccb1eabc09e3523bb373ff50181893407a684bfabea9a0a6a3`.

## Blocking

1. **The script never runs OpenTofu in the stack directory.** It sets `STACK` but has no `cd "$STACK"` and no `-chdir`. Section 5 starts in `<clinic-checkout>`, so every `tofu plan`, `apply -refresh-only`, `show` and `state list` runs at the repo root, which has no `.tf` files. `baseline` fails, so the sitting cannot proceed (fails closed). `rollback` is affected too. `provider-edge-apply.sh` does `cd "$STACK"`. The SHIM-TESTED label did not catch this because shims ignore the working directory. Fix: `cd "$STACK"`, and make the shim assert the directory.

2. **`cleanup` can delete the live state.** It deletes every state version except `migrate.json.post_version`; `IsLatest` is fetched and ignored.
   - The plan explicitly allows running it "after the edge apply + 7 days" (sections 0 and 3). The current version is then the post-apply one, so it is permanently deleted, the migration-time version becomes current, and the 11 edge resources drop out of state.
   - The same happens after `rollback`: `verify.json` stays, so `cleanup` deletes the restored current state and the backup. Only prose says not to.
   - Fix: never delete the version with `IsLatest`; delete only versions known to be plaintext (older than `post_version`); refuse if `rollback.json` exists; delete the backup only after those checks.

3. **`rollback` has no gate against use after the edge apply.** It overwrites the state key with the pre-edge backup without comparing the current `VersionId` with `migrate.json.post_version`, without `lock_absent`, and without checking the caller account. After an edge apply it would forget the 11 resources and then print `ROLLBACK_OK`, because the pass criterion is exactly "11 to add". Section 6 says "never do that"; the script must enforce it: refuse unless the current version is the recorded post-migration one (or the known failed-migrate state, confirmed by a flag, with 5 resources), check the lock, and check the account. Apply the account check to `backup`, `migrate` and `cleanup` as well; today only `preflight` has it, and a "new one with the same env" shell is allowed.

## Non-blocking

4. **"A lost private dir is not fatal" is not true** (sections 3 and 6, earlier item 2). `rollback` starts with `require_ok backup.json`, which lives in `$PRIVATE_DIR`. Accept the recorded backup key and sha256 as arguments. Also do not put a directory kept for 7 or more days under `$TMPDIR`; macOS purges it.
5. **Raw output reaches the terminal** on failure (`tail -20` of plan output), against section 9 rule 1. It can carry resource ids or ARNs (the signing value is the placeholder). Print only `Error:` summary lines, or the file path.
6. `config_is_migration` / `config_is_final` grep the whole file, comments included. A PR B comment mentioning "fallback" would fail `verify`. It fails closed; strip comments first.

## Secret exposure

No account id, ARN, access key or real secret seen in the document. The placeholder is passed per command and never exported.

## CI at review time

All checks on the head are SUCCESS, including `ci-required`. Docs-only diff (1 file). Head re-checked with `gh pr view`: unchanged.
