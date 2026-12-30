# Provider-edge plan checker — founder commands, rules and proposed answers for Q-613/Q-615/Q-616 (Q-736 / Q-448, S10-G1)

Status: **TOOLING ONLY — nothing applied, no state or secret read, no cloud call, no decision recorded.** Built by `deepseek` for the founder-session readiness pack gap **S10-G1** (ORDER `20261231T0330Z` item 2; Q-736). Docs plus one read-only Node script and its fixtures; no flag, gate, IAM, schema or deploy change.

## What it is

`scripts/separation/provider-edge-plan-check.mjs` is a **pure, read-only checker** for the saved plan of the provider-sites edge apply. It reads the JSON produced by `tofu show -json <saved plan>` and the sha256 of the saved plan file, then prints **PASS** or **STOP** (exit 0 / 1; invalid input or arguments exit 2). It never reads the real secret, state bucket or any cloud API; it never applies anything; it prints changed **key names only**, never before/after values.

It exists because a saved plan embeds variable values (including the ingress signing key), so the founder creates the only valid saved plan in session; an agent must not create it or read the secret. The checker is the review gate for that plan.

## Rules (what PASS requires)

1. **Exactly the 11 expected creates and nothing else** — in the real plan-address form, with the module prefix and the count index (read at Clinic `origin/main` `7337ac2b`: `infra/tofu/live/staging/frankfurt/provider-sites/main.tf:34` `module "provider_site_edge"`; `infra/tofu/modules/aws/provider-site-edge/main.tf` uses `count` on each of these, lines 57, 99, 105, 112, 129, 148, 182, 209, 298, 306, 363):
   - `module.provider_site_edge.aws_acm_certificate_validation.wildcard[0]`
   - `module.provider_site_edge.aws_cloudfront_key_value_store.ingress[0]`
   - `module.provider_site_edge.aws_cloudfrontkeyvaluestore_key.ingress_secret[0]`
   - `module.provider_site_edge.aws_cloudfront_function.host_header[0]`
   - `module.provider_site_edge.aws_cloudfront_cache_policy.per_host[0]`
   - `module.provider_site_edge.aws_cloudfront_origin_request_policy.ingress_signature[0]`
   - `module.provider_site_edge.aws_cloudfront_origin_request_policy.journey[0]`
   - `module.provider_site_edge.aws_cloudfront_multitenant_distribution.sites[0]`
   - `module.provider_site_edge.aws_cloudfront_connection_group.sites[0]`
   - `module.provider_site_edge.aws_cloudfront_distribution_tenant.wildcard[0]`
   - `module.provider_site_edge.aws_route53_record.wildcard[0]`
   Bare `<type>.<name>` addresses are not accepted (a plan using them stops as 1 extra + 11 missing): the module prefix + count index is the real saved-plan form.
2. **No update, no delete, no replace** (`delete+create` or `create+delete`), no other action: each is a STOP with the address, actions and per-resource modification impact (top-level changed/removed key names only). A delete or replace counts as a destroy.
3. **No extra create, no missing expected create, no duplicate create.** A **16-add** plan (empty state / wrong state bucket) stops with `extra creates: 5`.
4. `no-op` (and data `read`) entries are ignored and counted — **unless** they carry `change.importing` (an import) or `previous_address` (a state move): both change state and are a STOP (`STATE_CHANGE`).
5. **Refuse a plan that is not a complete, error-free run:** `errored: true` (`PLAN_ERRORED`), `complete: false` (`PLAN_INCOMPLETE`) or any non-empty `deferred_changes` (`DEFERRED_CHANGES`) is a STOP.
6. **Plan hash recorded:** the sha256 of the saved **plan file** (binary `.tfplan`, not the JSON) is validated (64 hex) and printed on the PASS/STOP line (`plan-sha256=…`).
7. The PASS line also prints the rollback pointer: no existing resource is changed or destroyed; to undo the 11 additions use the ordered rollback in `FOUNDER_APPLY_COMMANDS.md`. **A PASS binds only the hashed plan file it was given — see "Apply the checked plan file" below.**

Fixtures and red-first tests: `scripts/separation/provider-edge-plan-check.test.mjs` + `scripts/separation/fixtures/provider-edge-plan/` (11-create pass with/without no-ops; update; delete; replace both orders; 16-add empty state; 12-add extra; 10-add missing; no-op only; **no-op importing; no-op previous_address; errored; incomplete; deferred**; malformed input; CLI exit codes and hash; adversarial newline injection; doc hygiene; purity guard). CI runs `scripts/separation/*.test.mjs`.
 `scripts/separation/provider-edge-plan-check.test.mjs` + `scripts/separation/fixtures/provider-edge-plan/` (11-create pass with/without no-ops; update; delete; replace both orders; 16-add empty state; 12-add extra; 10-add missing; no-op only; malformed input; CLI exit codes and hash; purity guard). CI runs `scripts/separation/*.test.mjs`.

## Exact founder commands (founder only, own MFA session — never an agent)

Run in the founder's own TEST session with the stack's real variables (the signing key is read from the founder's secure store; never paste it into chat, a repo or the command line). One chained block, private temp dir (`umask 077`), fail fast (`set -euo pipefail`), no stale plan can be re-used, and both the JSON and the plan file come from the same `tofu show -json` source. Run from the Clinic **repository root**:

```bash
set -euo pipefail
umask 077
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# 1) Prerequisites exactly as FOUNDER_APPLY_COMMANDS.md "Plan": TEST account + MFA session, the provider-sites state
#    bucket kx-tofu-state-<TEST-ACCOUNT-ID>-eu-central-1, TF_VAR_origin_domain=sites-origin.test.kiorly.com,
#    TF_VAR_wildcard_zone_id, and TF_VAR_origin_edge_secret read from the founder's own secret store (never on argv).
cd infra/tofu/live/staging/frankfurt/provider-sites
tofu state list | sort                 # must print the 5 instances already applied (certificate, SNS topic, 3 alarms)

# 2) One chain: plan -> JSON -> hash -> check (a failed step stops the whole block; nothing older can be hashed)
tofu plan -out="$TMP/plan.tfplan"
tofu show -json "$TMP/plan.tfplan" > "$TMP/plan.json"
HASH="$(sha256sum "$TMP/plan.tfplan" | awk '{print $1}')"
node "$OLDPWD/scripts/separation/provider-edge-plan-check.mjs" --plan-json "$TMP/plan.json" --plan-file "$TMP/plan.tfplan"

# 3) Only after exit 0: record the PASS line + hash, then apply THE CHECKED FILE (re-hash immediately first)
[ "$(sha256sum "$TMP/plan.tfplan" | awk '{print $1}')" = "$HASH" ]
tofu apply "$TMP/plan.tfplan"
```

- **Exit 0** prints `PASS provider-edge plan: 11 expected creates, 0 change, 0 destroy, 0 replace; plan-sha256=<hash>`. Record the hash and that line in the session evidence. **Apply the checked file** (`tofu apply "$TMP/plan.tfplan"`), not fresh `-target` commands — see below. Before that apply, resolve the F9 state-protection STOP (Q-616), the `www`/`mail` decision (Q-615) and the certificate-alarm decision (Q-613) as recorded in `FOUNDER_APPLY_COMMANDS.md`.
- **Exit 1** prints `STOP provider-edge plan: …` with every violation (update/delete/replace impact keys, extra/missing creates, state-change no-ops, errored/incomplete/deferred plan). **Do not apply.** A 16-add plan means the wrong state bucket/empty state.
- **Exit 2** means the input or arguments are invalid (not a plan JSON, unreadable file, bad hash); nothing was checked.
- Keep `plan.tfplan` and `plan.json` inside the private temp dir; a saved plan carries variable values and `tofu show -json` keeps them in plain text (including the ingress signing key). This checker never rewrites or redacts the JSON. Never commit either file; the `trap` deletes both when the block exits.
- Do not pass the secret on the command line; use the founder's environment/secret store as in the runbook. Agents never run this against the real secret.

## Apply the checked plan file (the plan that PASSed is the plan that is applied)

The PASS line and `plan-sha256` bind **only** the saved plan file. The runbook's "Apply order" below uses fresh `tofu apply -target=...` commands; those would build a **different** plan from the one checked, so for this edge apply **do not use the `-target` steps** — apply the checked saved plan instead:

```bash
# still in infra/tofu/live/staging/frankfurt/provider-sites, TMP + HASH from the block above:
[ "$(sha256sum "$TMP/plan.tfplan" | awk '{print $1}')" = "$HASH" ]   # unchanged since PASS
tofu apply "$TMP/plan.tfplan"
```

- A re-plan or any new `-target` apply is a new plan and needs a new hash/PASS.
- `FOUNDER_APPLY_COMMANDS.md` "Apply order" is annotated with this rule; its target steps remain only for fresh-account/other cases.
- `plan.tfplan` is git-ignored under `infra/tofu`; keep the JSON in the private temp dir too.

## Rollback (unchanged; see `FOUNDER_APPLY_COMMANDS.md` `## Rollback`)

The 11 expected changes are all creates: no existing resource is updated or destroyed, so there is no in-place change to undo. `KX_SITES_ROUTE=off` + caddy recreate is the instant off switch; to revert the edge, follow the runbook's ordered targeted destroys (wildcard DNS first; certificate and alarms last), and for the image use `ecr-protect.sh restore --manifest` before the older tag. The checker refuses any plan that would delete or replace a resource (that is a STOP, not a rollback path).

## Proposed answers for Q-613, Q-615, Q-616 (for coordinator/founder ruling — none recorded here)

These are proposals only; the three rows stay OPEN until the coordinator/founder decides. They are written so the 11-create pass above remains the 11-add / 0-change / 0-destroy plan.

**Q-613 — certificate expiry alarms publish to a topic with zero subscriptions.**
- Proposal: **accept the unmonitored stack topic for this edge apply** (it keeps the plan at exactly 11 add / 0 change / 0 destroy) and record the gap; open a separate reviewed change to re-point the three alarms to the monitored TEST sink `kx-test-alerts-edge`. That re-point is MEASURED as **11 add, 3 change, 1 destroy** (the empty stack topic), so it **must not** be folded into this plan — the checker would (correctly) STOP on the destroy and it needs its own decision/window.
- Alternative: re-point first, in a separate reviewed window; more monitoring, more change and a destroy, later edge apply.
- Why not silently fold it in: a plan with 1 destroy is refused by design; zero-destroy is a hard rule, not an oversight.

**Q-615 — `www.test.kiorly.com` and `mail.test.kiorly.com` have no exact records; `create_wildcard_dns = true` would resolve them to the provider edge (empty 404).**
- Proposal: **accept the unknown-host 404 for `www` and `mail`** for this TEST edge apply (do not add exact records in this plan: extra DNS resources would break the 11-create rule and touch shared names), record the acceptance, and keep `www`/`mail` out of provider slug issuance. Revisit before any production/live use.
- Alternative: add exact A/AAAA records in a separately reviewed change after this apply; still keep them out of slug issuance.

**Q-616 — provider-sites state is plaintext JSON with SSE-S3 only; this apply writes the ingress signing key into that state.**
- Options: (a) **migrate the stack to the KMS-encrypted state backend first** (separate reviewed change/window; state migration with founder approval; the cleanest protection for the signing key at rest), or (b) **accept SSE-S3 for TEST** with the existing bucket controls (public access blocked, versioning enabled), restrict bucket access, record the acceptance, and rotate the signing key after the exercise (treat it as TEST-only).
- Proposal/ranking: **prefer (a) if the migration can be done in its own reviewed window before the edge apply**; otherwise (b) with recorded rationale and post-apply rotation. Do not migrate state as part of this plan, and do not let an agent migrate it.

## What this does not do

No apply, no plan creation by an agent, no secret read, no state read, no AWS call, no flag/gate/launch change, no TEST/LIVE claim. Q-736 is the checker tooling; Q-613/615/616 remain OPEN decisions and Q-448 readiness is unchanged by this file.
