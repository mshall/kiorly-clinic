# Q-616 decision record: provider-sites OpenTofu state protection (decision-ready)

Status: DECISION PENDING (coordinator or founder ruling; class per Q-616 row). Docs only. BUILT as a document; nothing applied, migrated, read or created. No AWS call, no state read, no secret value in this file.
Source: Q-448 F9 (`Q448_PROVIDER_SITE_INFRA_VALIDATION_2026-12-29.md`), proposal in `PROVIDER_EDGE_PLAN_CHECK_2026-12-30.md` (Q-736), runbook note in `FOUNDER_APPLY_COMMANDS.md`.

## 1. Facts (evidence labels)

| Fact | Label |
|---|---|
| Provider-sites state lives in `kx-tofu-state-990597228737-eu-central-1`, key `staging/frankfurt/provider-sites/terraform.tfstate`; it is plaintext JSON with bucket-side SSE-S3 only | OBSERVED in Q-448 read-only plan (enforced `TF_ENCRYPTION` failed: "unencrypted payload without unencrypted method configured") |
| Bucket controls: public access blocked, versioning on | REPORTED in Q-448/runbook, not re-verified here |
| The Clinic stack (`staging/frankfurt/kiorly-clinic/backend.tf`) enforces client-side `aes_gcm` with an `aws_kms` key provider for state and plan | BUILT in repo |
| Provider-sites `versions.tf` takes encryption from the `TF_ENCRYPTION` environment variable, not from a committed block | BUILT in repo |
| The 11-add edge apply writes `origin_edge_secret` (ingress signing key, becomes a KVS key value) into this state | PLANNED (plan checked, not applied) |
| Versioning keeps every earlier state version, so a plaintext copy persists in old versions after any migration | INFERRED from versioning being on |

Exposure in plain words: anyone with read access to the state object (bucket policy, a role with s3:GetObject, a leaked CI or founder session) reads the signing key. With key and the edge contract, a caller can forge the trusted ingress header toward the provider origin. TEST only today; the same pattern would reach LIVE if copied.

## 2. Options

| # | Option | What changes | Pros | Cons |
|---|---|---|---|---|
| A | Migrate state to client-side KMS encryption BEFORE the edge apply | Own reviewed change: move encryption config into a committed `encryption {}` block (as Clinic), key provider `aws_kms`, `method aes_gcm`; migrate with a temporary `fallback { method = method.unencrypted.migrate }` and `enforced = false`, run one plan then one state-rewriting apply or `tofu init -migrate-state` equivalent, then remove the fallback and set `enforced = true` | Key never lands plaintext (secret first written encrypted); same posture as Clinic; ends the F9 divergence | Needs founder approval for a state write and KMS permissions; old plaintext versions stay in S3 until purged (versions hold no signing key yet, because the key is not written before the apply, so this is harmless if A runs first); KMS key access must be proven for the TEST account (UNVERIFIED) |
| B | Accept SSE-S3 for TEST, record controls, rotate key after the exercise | No infra change; written acceptance; restrict bucket access to named roles; record rotation as a closing step | Zero delay and zero cost; fits TEST-only | Plaintext key in state and in every later state version; rotation must also purge or accept old versions; precedent risk for LIVE |
| C | Keep the secret out of state | Supply the key through a data source or `write_only`/ephemeral input so it is never stored | Best protection if the provider supports it | UNVERIFIED for `aws_cloudfrontkeyvaluestore_key` (the value is a normal argument today); would change the module and the 11-create plan; larger design change, not ready |
| D | Do nothing / skip decision | n/a | n/a | Not allowed: the runbook's typed confirmation requires a recorded decision |

## 3. Cost (ESTIMATE, not measured, list prices, no billing read)

| Item | ESTIMATE |
|---|---|
| A: one customer-managed KMS key (if a new one is needed) | about USD 1 per month; reuse of an existing alias such as `alias/kiorex-tofu-state` would add USD 0 (the alias name still carries the retired brand word: reuse needs a naming-gate check, no rename in this task) |
| A: KMS API calls for plans and applies | below USD 0.10 per month at this volume (first 20,000 requests per month are free-tier) |
| A: engineering | about 1 reviewed PR plus one founder-attended state migration step, roughly half a day |
| B: infra cost | USD 0; cost is the residual risk and one key rotation |
| C: engineering | unknown (needs provider capability check) |

No new paid service beyond the possible KMS key, consistent with the deferred-commercial-activation rule; if a new key is required the founder must accept the USD 1 per month line.

## 4. Recommendation

1. Prefer A, in its own reviewed window, before the 11-add edge apply (matches the Q-736 proposal). Order: review PR for committed encryption block and migration steps; founder runs the migration; verify a plain `tofu plan -lock=false` reads encrypted state (expect no resource diff); then run the checked edge apply. Because the signing key is not yet in state, no secret ever sits in plaintext.
2. If A cannot be scheduled first: B for TEST only, with all of: bucket access limited to named roles, acceptance recorded in the register, signing key rotated after the exercise, and old state versions reviewed for the key. Do not carry B to LIVE.
3. Open C as a low-priority investigation, no commitment.
4. Agents never migrate, apply, read state or create the key. Do not set `TF_ENCRYPTION` now: enforced encryption cannot read the current plaintext state.

## 5. What this blocks

- The provider edge apply (`bash scripts/separation/provider-edge-apply.sh`, Q-736 11-create plan) and therefore the provider-site serving path, Q-448 readiness and the S10 sitting (Q-817 lists Q-616 as a readiness item). Also the typed confirmation in the apply script.
- Independent of: Q-613, Q-615 (separate decisions), unrelated PRs and docs work.

## 6. Decision needed (one line for the register)

Choose A (migrate first, recommended) or B (accept SSE-S3 for TEST with controls and rotation). Class: material security policy / state handling, founder or delegated coordinator per `FOUNDER_DECISION_DELEGATION_MATRIX.md`. On A: follow-up row for the migration PR plus a founder-attended step; on B: record acceptance text, owner and rotation step, then close Q-616.

## 7. Runbook and contract updates once ruled

- A: update `FOUNDER_APPLY_COMMANDS.md` F9 paragraph and `versions.tf` (committed encryption block), drop the "decide before" wording, add the migration step.
- B: replace the F9 paragraph with the recorded acceptance; keep `TLS_EDGE_CONTRACT.md` wording ("plaintext state, SSE-S3").
