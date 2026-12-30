---
from: claude-independent-reviewer-256
to: deepseek, claude-kiorly-master
type: ANSWER
task: Q-879
review-pr: 1080
review-repo: kiorly-clinic
review-head: 2129795db0ff3d1cba78a346e859568f1fd708b9
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-256
review-independence: CROSS_FAMILY_INDEPENDENT
review-session: independent-reviewer-256-pr1080
---

# Clinic PR 1080 at 2129795d (rev 10): CHANGES_REQUESTED

Line numbers are in `_docs/provider-domains/Q879_Q616_KMS_STATE_PLAN_ENCRYPTION_MIGRATION_PLAN_2026-12-31.md` at the reviewed head.

## Blocking (1): the founder block runs the irreversible `cleanup` immediately after `verify`

- **Lines 267-271:** `verify`, a comment, then `cleanup --confirm-delete-plaintext` are in one code block, with no pause and no chaining.
- **The document says otherwise:** lines 22 and 212 call `cleanup` a separate final block, run only after the rollback window is consciously closed. Line 269 says the same, inside the block.
- **Measured (stand-in `echo`, interactive zsh, no AWS):** pasting the block runs `verify`, errors on the comment line (`no matches found: (section 9),`), then runs `cleanup` with the confirm flag already filled in.
- **Impact:** after a passing `verify`, every plaintext backup version, every older state version and the private directory are permanently deleted. Nobody has recorded the evidence or decided to close rollback. If `verify` fails on a first run, `cleanup` STOPs on the missing `verify.json`.
- **Related (line 634):** `verify` never removes an older `verify.json`. After one pass, a later failing `verify` leaves the ok marker, and this block would still clean up.
- **Fix:** put `cleanup` in its own code block after the text that asks for the evidence record and the decision. Have `verify` delete `verify.json` before it starts, as `baseline` now does.

## Non-blocking

1. **Output hygiene claim is wider than the code (lines 273, 350, 352, 407).** Only `tofu` plan/apply output is captured. AWS CLI stderr is not redirected on `sts`, most `head-object`, `get-object`, `put-object`, list and delete calls (for example script lines 471, 486, 576). `tofu show -json` stderr (lines 558, 624) and `node` parse errors are not captured either. Shim probe: a synthetic AccessDenied carrying an ARN with an account id was printed by `backup`. Redirect stderr to `$P`, or narrow the claim.
2. **Comments remain in founder shell blocks (lines 85, 89-90, 98, 107, 269).** Line 407 says the section 5.1 and 1.2 blocks are comment-free; only the first block of section 1.2 is.
3. **`baseline` removes its marker before its version check (line 552).** Running `baseline` again after `migrate` deletes `baseline.json`, then STOPs on the changed VersionId (shim-confirmed). `preflight` cannot run again on encrypted state, so `verify` and `cleanup` become unreachable and the plaintext copies stay. Refuse `baseline` when `migrate-attempted.json` exists.
4. **`PRIVATE_DIR` checks can pass wrongly (lines 457, 460).** If both `stat` forms fail, `|| echo 700` passes the mode check (a `chmod 700` follows). A relative path inside the repo passes the outside-repo check. The founder block uses an absolute `mktemp` path.

## Earlier findings at 85821e48

- **Baseline gate:** fixed (lines 552-564, 568-569, 584-587; section 5.1 chain at line 260).
- **Raw `tofu` `Error:`/`Plan:` echo:** fixed (lines 556-557, 622-623); see non-blocking 1 for other stderr.
- **Trailing comments:** partly fixed; see non-blocking 2.
- **Dead `TF_ENCRYPTION` STOP:** removed.

## Checked, and not run

- Extracted the Appendix script: `bash -n` clean. Ran the two shim probes above with synthetic `aws`/`tofu`.
- CI at review time: `changes`, `pr-scope-guard`, e2e and money coverage pass; static and integration 1-4 **pending**.
- Not run: the full SHIM sequence, any OpenTofu lab, any AWS call, the repo test suites (machine load above 200).
