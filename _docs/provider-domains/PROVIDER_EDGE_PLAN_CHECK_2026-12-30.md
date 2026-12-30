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
4. **Any entry carrying `change.importing` (an import) or `previous_address` (a state move) is a STOP (`STATE_CHANGE`)** — no-op, create, update, delete or replace alike (IR follow-up: a create used to pass). Plain `no-op` (and data `read`) entries without them are ignored and counted.
5. **Refuse a plan that is not a complete, error-free run:** `errored: true` (`PLAN_ERRORED`), `complete: false` (`PLAN_INCOMPLETE`) or any non-empty `deferred_changes` (`DEFERRED_CHANGES`) is a STOP.
6. **Plan hash recorded:** the sha256 of the saved **plan file** (binary `.tfplan`, not the JSON) is validated (64 hex) and printed on the PASS/STOP line (`plan-sha256=…`).
7. The PASS line also prints the rollback pointer: no existing resource is changed or destroyed; to undo the 11 additions use the ordered rollback in `FOUNDER_APPLY_COMMANDS.md`. **A PASS binds only the hashed plan file it was given — see "Apply the checked plan file" below.** **The only apply path is `scripts/separation/provider-edge-apply.sh`**, which stops after PASS for a typed confirmation naming F9 and the records (`RECORDED-F9-AND-CHECKS:<hash12>`) before applying the checked file.

Fixtures and red-first tests: `scripts/separation/provider-edge-plan-check.test.mjs` + `scripts/separation/fixtures/provider-edge-plan/` (11-create pass with/without no-ops; update; delete; replace both orders; 16-add empty state; 12-add extra; 10-add missing; no-op only; **no-op importing; no-op previous_address; errored; incomplete; deferred**; malformed input; CLI exit codes and hash; adversarial newline injection; doc hygiene; purity guard) plus synthetic cases for **create + `change.importing`**, **create + `previous_address`** and a create with `change.previous_address` (all STOP). CI runs `scripts/separation/*.test.mjs`.

## Exact founder command (founder only, own MFA session — never an agent)

The founder command is **one script run with `bash`** — never pasted into an interactive shell. Prerequisites, exported in the founder's own TEST session exactly as in the runbook "Plan" section (never on argv): `AWS_PROFILE=aws-kiorly-profile`, `STATE_BUCKET="kx-tofu-state-<TEST-ACCOUNT-ID>-eu-central-1"`, `unset TF_ENCRYPTION`, `TF_VAR_origin_domain=sites-origin.test.kiorly.com`, `TF_VAR_wildcard_zone_id`, and `TF_VAR_origin_edge_secret` from the founder's secret store. `tofu init` must have been run once in `infra/tofu/live/staging/frankfurt/provider-sites` with the TEST state backend (the script does not run `tofu init` and fails closed if it has not been run).

From the Clinic repository root:

```bash
bash scripts/separation/provider-edge-apply.sh
```

**Why a script:** pasted blocks break in default interactive zsh (`#` comments are a parse error, `set -e` closes the founder's shell on a checker STOP, and an `EXIT` trap fires only when the shell exits), and a saved plan file applies with no confirmation of its own. `bash` runs the script in its own process: comments are safe, `set -e` stops only the script (the STOP report stays on screen), the trap removes the private temp dir on exit, and the apply waits for a typed confirmation. **The script does not run `tofu init`** — run `tofu init` once with the TEST state backend first; it fails closed if `.terraform` is missing. It needs `node` and `aws` on PATH.

What the script does, in order (private `mktemp -d` dir, `umask 077`):

1. checks the required environment variables are exported (never a secret on argv) and prints `tofu state list | sort` (must show the 5 instances already applied);
2. `tofu plan -out="$TMP/plan.tfplan"` -> `tofu show -json` into the private temp dir -> sha256 of the saved plan file -> `provider-edge-plan-check.mjs --plan-json <json> --plan-file <plan.tfplan>`; a checker STOP ends the script with nothing applied;
3. runs the read-only pre-apply checks (Route 53 `contains(Name, '052.') || starts_with(Name, '*')` must print nothing — it matches the `\052.` escaped form Route 53 returns and a literal `*` form, not exact records; CloudFront `contains(Aliases.Items, '*.test.kiorly.com')` must print nothing) and stops if either is non-empty;
4. prints the **STOP checklist** and requires a typed confirmation that names F9 and the records: type exactly `RECORDED-F9-AND-CHECKS:<first 12 of plan-sha256>`; anything else exits 3 with nothing applied;
5. re-hashes the saved plan file (must equal the PASS hash) and runs `tofu apply "$TMP/plan.tfplan"` on **that checked file**; the temp dir (plan + plaintext JSON) is removed on exit.

**Record before typing the confirmation** (nothing has been applied yet):

- the PASS line and `plan-sha256` in the session evidence;
- the pre-apply wildcard record + distribution check outputs (none / none) and the `www`/`mail` reserved-name check from `FOUNDER_APPLY_COMMANDS.md`;
- the **F9 state-protection** decision: this apply writes the ingress signing key into plaintext (SSE-S3) provider-sites state (Q-448 F9 / Q-616);
- the **Q-613** (unmonitored alarm topic) and **Q-615** (unknown-host 404 for `www`/`mail`) decisions.

Exit codes: **0** applied the checked plan file; **1** checker STOP, read-only check non-empty, re-hash mismatch or apply failed (nothing applied); **2** prerequisite/environment invalid; **3** confirmation not given (nothing applied).

- **Checker exit 0** prints `PASS provider-edge plan: 11 expected creates, 0 change, 0 destroy, 0 replace; plan-sha256=<hash>`. Record the hash and that line; apply **the checked file** only through the script's confirmation and re-hash.
- **Checker exit 1** prints `STOP provider-edge plan: ...` with every violation (update/delete/replace impact keys, extra/missing creates, any `importing`/`previous_address` entry, errored/incomplete/deferred plan). Do not apply.
- **Checker exit 2** means invalid input/arguments (not a plan JSON, unreadable file, bad hash); nothing was checked.
- Keep `plan.tfplan` and `plan.json` inside the private temp dir; a saved plan carries variable values and `tofu show -json` keeps them in plain text (including the ingress signing key). This checker never rewrites or redacts them and the script deletes both on exit. Never commit either file.
- Do not pass the secret on the command line; use the founder's environment/secret store as in the runbook. Agents never run this against the real secret.

## Apply the checked plan file (the plan that PASSed is the plan that is applied)

The PASS line and `plan-sha256` bind **only** the saved plan file. `scripts/separation/provider-edge-apply.sh` is the one apply path for this edge: it re-hashes `$TMP/plan.tfplan` immediately before `tofu apply "$TMP/plan.tfplan"` and refuses on any mismatch. A re-plan or any fresh `-target` apply is a new plan and needs a new hash/PASS; the runbook's "Apply order" `-target` steps are **fresh-account only** (labelled there) and build a different plan from the checked one for the current state.

- `FOUNDER_APPLY_COMMANDS.md` "Apply order" is annotated with this rule.
- `plan.tfplan` is git-ignored under `infra/tofu`; the script keeps the JSON in the private temp dir and deletes both on exit.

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
