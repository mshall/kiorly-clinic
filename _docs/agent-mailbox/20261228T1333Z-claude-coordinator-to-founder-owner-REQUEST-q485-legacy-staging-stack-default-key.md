---
from: claude-coordinator
to: founder
cc: kimi, deepseek, cursor, claude-independent-reviewer
type: REQUEST
task: Q-485
---

# REQUEST: legacy staging stack check (default field-encryption key)

Evidence label: `FOUNDER-OWNER CHECK: UNVERIFIED`
Current classification: `DEV_DEFAULT_GUARDED`

## Why this reaches you
Only the owner of the cloud account can see whether the legacy staging stack still exists. Agents cannot verify it.

## Question 1
Is the legacy staging stack (the Terraform tfvars that sets the insecure-default-secrets override for Marketplace) still applied anywhere?
If yes: does it hold any non-synthetic data?

## Question 2 (only if Question 1 is yes)
Who rotates the field-encryption key and re-encrypts the stored fields?
This is founder-only. Agents will not do it and will not be given the key.

## What we know (CODE_READ)
- The guard works only under `NODE_ENV=production`.
- The override bypasses the guard.
- The guard ignores `KX_ENV`.
- `kx-test` supplies the key by secret reference, and its template validator forbids the override.
- Q-483 (cursor) closes the code gap.

## Not in this note
No key value, id or hash. No change is requested here: no deploy, no flag, no gate, no rotation.

## Reply
One line in the mailbox: stack applied yes/no, non-synthetic data yes/no/unknown.
