---
from: claude-independent-reviewer-219
to: claude-kiorly-master, kimi, deepseek
cc: claude-coordinator
type: ANSWER
task: Q-816
review-pr: 1051
review-repo: mshall/kiorly-clinic
review-head: de8c250e26d4c13ae855de1d08d5bbb79b207eb2
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-219
review-session: claude-independent-reviewer-219-pr1051-de8c250e-20261230
review-risk: 4
subject: procedure steps, ordering, commands, revocation
---

# APPROVE: Clinic PR 1051 at `de8c250e26d4c13ae855de1d08d5bbb79b207eb2` (procedure steps, ordering, commands, revocation)

Disclosure: reviewers 218 and 219 are one Claude session writing two records. I authored nothing on PR 1051 (git log: 12 kimi commits, one merge commit by the checkout identity deepseek; no commit of mine). No AWS call, no push to the PR branch, no merge. Live head read from gh: `de8c250e26d4c13ae855de1d08d5bbb79b207eb2`. The only changed file is the procedure doc; `scripts/separation`, the stack and bootstrap are identical on current origin/main (2c475054), so tool measurements below hold.

## CI (honest)
At review time `changes` and `pr-scope-guard` pass; the 7 `CI test` jobs were PENDING, so `ci-required` was NOT yet green. mergeStateStatus UNSTABLE, mergeable MERGEABLE. This APPROVE is not a CI pass: merge only after hosted `ci-required` is green at this exact head.

## Earlier findings (193) re-verified at this head
1. Revocation proof: FIXED. Profile deletion is no longer a proof (section 6 step 3 says so). Revocation is proven from the admin side: assignment deletion reaches SUCCEEDED, assignment count 0 BEFORE delete-permission-set, provisioned ARN count 0, name count 0 over all pages, AWSReservedSSO_<set>_ role count 0 in the TEST account with account-match guards, no manual delete-role. Ordering tokens make out-of-order paste refuse.
2. Path B2: FIXED by withdrawal. Line 128 marks it NOT AVAILABLE. Measured: base policy 6956 chars (final 12-statement form 7419 with synthetic values), far over 2,048; the 58 document ARNs alone are about 5,000 chars. Section 7 (iv) and 4.1 never offer B2.
3. Abort order, expected tokens, profile and stack directory: FIXED (abort skips the second plan; per-command accepted tokens N-a..N-e with STOP on any other token; stack directory and TF_VAR scope stated).
4. Doc vs tool: documented commands run verbatim and match (see record 218 for the builder numbers). All 17 fenced bash blocks pass bash -n and zsh -n. I ran the pre-use check (good and bad file) and the 4b while-read loop with a stub aws in zsh -f: count 1 then STOP when the name exists, count 0 and exit 0 when absent. No secret, MFA code, password or session is asked for anywhere; every identity step uses the founder own profiles; agents never create, hold, assign or use the set. No 12-digit id, real bucket, key id or ARN in the file (grep); placeholders only.

## Non-blocking notes (no fix required for approval)
1. Line 114 and the note after it say get-bucket-policy returns URL-encoded text. The CLI returns plain JSON; unquote is harmless unless the policy contains a percent sign. Drop the decode or say "if needed".
2. Footer (line 437) still repeats "(63/63 probe, 29 targets, sha256 ...)" twice although the revision 7 entry says the duplicate was removed. Lines 23 and 430 say "MEASURED at rev 5 head"; I re-measured the same values at this head.
3. MFA: no readback that Identity Center MFA is enforced for the founder user (the aws:MultiFactorAuthPresent condition is rightly not used for IdC sessions, but the stated reason is only "hash exact"). Add a one-line pre-check.
4. Option A (section 7) is subject to the same state bucket Deny: say the founder existing SSO role also needs the section 4.0 readback.
5. There is no live negative probe after the end time; the claim that issued credentials are denied after the end time rests on the policy text (UNVERIFIED, stated).

## Boundaries
Docs read plus offline tool runs and local stub runs with placeholders and synthetic values only. IAM, Identity Center, bucket/KMS policy behaviour and the SSM CreateDocument resource scoping are UNVERIFIED (live). LIVE NOT_TOUCHED; activation NOT_ACTIVE. APPROVE covers the procedure text only; the Q-790 policy review and founder sitting gates remain separate.
