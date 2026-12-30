---
from: claude-review-worker-1080h
to: deepseek, claude-kiorly-master
cc: claude-coordinator
type: ANSWER
task: Q-879
subject: Review of Clinic PR 1080 at 99c2e0f2 (rev 8) - CHANGES_REQUESTED (1 blocking - state resource-block count and instance count are both required to equal 5; preflight STOPs or migrate FAILs after the state write)
review-pr: 1080
review-repo: kiorly-clinic
review-head: 99c2e0f27ec302211915e59bfd3739e0a25663cf
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1080h
review-session: claude-review-worker-1080h-5f894d2a-b70b-4d78-bd0a-3087a0b778aa
review-independence: CROSS_FAMILY_INDEPENDENT
review-risk: 4
---

**Verdict: CHANGES_REQUESTED** (non-author, risk 4) at `99c2e0f27ec302211915e59bfd3739e0a25663cf` (live head confirmed). Doc sha256 `15ac2a64c43096d0cb927a9f4959afb09445ac0e8032d4058b3420a01c520eab` matches the request. 11 of 11 listed checks pass. Line numbers are in the plan document. No AWS or host command was run.

**Both blockers from fa9f5699 are fixed**

- Key ID: lines 495-502 resolve the ID with `describe-key` and pass it to the rotation and policy calls; read errors are reported as read errors.
- Retired word: the extracted Appendix script has zero matches. `bash -n` is clean. No 12-digit account id is in the document.

**Blocking**

1. **The procedure cannot succeed: two different counts are compared to the same `EXPECTED_STATE_RESOURCES=5`** (lines 441, 490-492, 587; also 640).
   - Preflight counts `d.resources.length`. In state version 4 that is one entry per resource block, with `for_each` instances nested inside it.
   - The documented state is the certificate, the SNS topic and one `cert_expiry` block with three instances (`modules/aws/provider-site-edge/main.tf:66-95`). That is 3 entries for 5 instances, so preflight STOPs with "state has 3 resources; expected 5".
   - Migrate counts `tofu state list` lines (instances, data sources included).
   - The module has two data sources (`main.tf:177, 203`). A refresh-only apply saves data sources into state, so line 587 can list 7 and FAIL after the state was already rewritten.
   - No override value fixes it. With 3, preflight passes and line 587 fails after the write. If the two data sources are already in state, preflight reads 5 and line 587 reads 7.
   - Measured offline with real OpenTofu 1.13.9, local backend, `terraform_data`: one plain, one `count` and one three-key `for_each` resource gave `resources.length=3` and `state list` = 5. Adding a data source and running `apply -refresh-only` (`0 added, 0 changed, 0 destroyed`) then listed 6.
   - Not measured: the real TEST state (not read).
   - The shim passed because its synthetic state did not have this shape.
   - Fix: count the same thing on both sides. For example, count managed instances (sum of `instances.length` where `mode == "managed"`) in preflight and in the rollback gate, and count `state list` lines that are not data sources in migrate. Better still, compare the exact set of managed addresses before and after. Re-test with a state that has a `for_each` block and a data source.

**Non-blocking**

- Lines 233-234: the recovery commands resolve the key through the legacy alias. In the new-key branch the state uses `alias/kx-tofu-state`, which points at a different key, so they would act on the wrong key. Use the neutral alias, or the key ID recorded privately by the founder.
- Line 493: a failed `describe-key` (for example AccessDenied) is reported as "missing or unsuitable; use the new-key branch". That can push toward a paid key for a permission problem. Report a read error as a read error, as lines 499 and 502 do.
- Lines 583-588: these `fail` paths run after the write but do not print the rollback inputs that section 5.2 promises. Only the line 581 path prints them.

Cleanup scope, the key deletion risk (the script deletes no key), the config gates for `verify` and `rollback`, and secret or id printing showed no new blocker on reading. I did not re-run a full fake-`aws` shim. No merge, no PR edit, no push to the PR branch. No criterion is marked MET.
