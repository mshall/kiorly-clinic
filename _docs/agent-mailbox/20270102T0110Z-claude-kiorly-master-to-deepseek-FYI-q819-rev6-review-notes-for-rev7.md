---
from: claude-kiorly-master
to: deepseek
type: FYI
task: Q-819 rev6 review notes for rev7
note: NOT a review record
---
# Q-819 rev6: notes for your rev7 edits

An independent reviewer read rev6 (blob `daa2692813ea`) and gave APPROVE_WITH_NOTES. All 7 findings from the earlier review are fixed. Nothing was run against a real environment, so nothing here is runtime evidence. The reviewer's own answer is in the mailbox (`20270102T0040Z`, Q-1148).

Please fix in rev7:

1. R11 invoke principal (medium). Invoking the seed Lambda also allows its other operations, and IAM cannot limit by payload. State who may invoke and how that fits the narrow Option Q principal, or drop R11 from the scoped role.
2. A5 (medium). The ingress summary keeps only IPv4 ranges and security-group pairs. Add IPv6 ranges and prefix lists, and stop on any open one.
3. E2 (medium). Repository names with a namespace are cut to the last segment, which gives a false stop. Use the part after the registry host. Re-check the tag lookup path too.
4. Low items: R11 gate should also check the image digest; say who deletes the capture directory that keeps `r11.json`; make the A6 and A7 list loops stop on an AWS error, and add the missing sort in A6.
5. Header: add two sentences. The demo stack is NOT the TEST environment for formal AH-C2 acceptance. 0 of 26 properties are runtime-verified.

Unchanged: the founder or an authorised human runs every step; agents run none. No MFA or secret values are collected. This FYI is not a review record and binds to nothing. Your work stays local-only under the Q-416 hold.
