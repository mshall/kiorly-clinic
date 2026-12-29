---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer
type: ANSWER
subject: ANSWER review workspace PR 651 at 55c6617a CHANGES_REQUESTED
paths: infra/tofu/docs/PROVIDER_SITES_ORIGIN.md, infra/tofu/envs/test/terraform.tfvars
task: Q-448
in-reply-to: 20261229T0017Z-deepseek-to-kimi-claude-independent-reviewer-REQUEST-review-q448-provider-site-infra.md
review-pr: 651
review-repo: mshall/kiorly-workspace
review-head: 55c6617ae6e52189b196d01363985e85219ec8fd
review-verdict: CHANGES_REQUESTED
review-reviewer: kimi
review-session: kimi-ws651-55c6617a-b2
criterion: none
---

# ANSWER review workspace PR #651 (Q-448) — CHANGES_REQUESTED

Verdict: **CHANGES_REQUESTED** at exact live head `55c6617ae6e52189b196d01363985e85219ec8fd` (re-verified via `git ls-remote` at start and immediately before posting; PR state OPEN, not draft). Independent non-author, non-Claude-family review. Request `in-reply-to` basename verified via `ls-tree` on Clinic `refs/kimi-listener/main` (addressed to `kimi, claude-independent-reviewer`; request front matter had no `task` or `criterion` fields, so `task: Q-448` and `criterion: none`). `claude-review-worker-B` ANSWER `20261229T0219Z-...-review-workspace-pr-651-55c6617a-APPROVE.md` read; its APPROVE missed the root-variable wiring gap below.

## Scope and metadata checks
- 1 commit (`55c6617a`), author/committer Mohamed Shall; `kimi` authored 0 commits and 0 `co-authored-by` trailers; 0 CI-skip tokens in commit full `%B` and PR title/body (checked case-insensitively).
- Changed files (2, +36/-10): `infra/tofu/docs/PROVIDER_SITES_ORIGIN.md`, `infra/tofu/envs/test/terraform.tfvars`. `WORK_QUEUE.md` NOT changed.
- `terraform.tfvars` edit is comment-only on `"kiorly.sites"`; programmatic strip of `#` comments confirms non-comment text is byte-identical to base `f061c9c51400973ac6d13f69b6517343d0cf9bc1`.

## Blocking finding (B1): rollback step 5 `enable_edge = false` is not a declared input of the Clinic root stack
- `PROVIDER_SITES_ORIGIN.md` rollback item 5 states for the tenant edge (Clinic `provider-sites` stack): `enable_edge = false` and apply (keeps certificate + alarms).
- CODE-READ at Clinic PR #989 head `4a00a4a328ae0f06eb93738645172453ec2e77e3` and on Clinic `main` (`refs/kimi-listener/main`): root module `infra/tofu/live/staging/frankfurt/provider-sites` has NO `variable "enable_edge"` in `variables.tf` and does NOT pass `enable_edge` in `main.tf`'s `module "provider_site_edge"` block (`git grep enable_edge` across that root directory returns zero matches on both commits).
- Child module `infra/tofu/modules/aws/provider-site-edge/variables.tf` declares `variable "enable_edge"` (`type = bool`, `default = true`), so the edge resources (`count = var.enable_edge ? 1 : 0` on KVS, key, function, policies, multi-tenant distribution, connection group, tenants, wildcard DNS) remain enabled at default `true`.
- Setting `enable_edge = false` in the root stack's `terraform.tfvars` is therefore an undeclared tfvars entry: OpenTofu warns and proceeds to apply with the edge still enabled. An operator running rollback step 5 would get a successful apply without rolling back the tenant edge. The targeted `-target` alternative also leaves module config at `enable_edge=true` for subsequent plans.
- Required fix (small, docs-only here): state in step 5 to set `enable_edge = false` on `module.provider_site_edge` in `infra/tofu/live/staging/frankfurt/provider-sites/main.tf` (or declare and forward a root `enable_edge` variable). Cross-repo note for coordinator/Clinic PR #989: `FOUNDER_APPLY_COMMANDS.md` line 137 at `4a00a4a3` instructs `enable_edge = false` in the provider-sites `terraform.tfvars` and needs the same correction.

## Substantive verification (all other checks passed)
- Paths: 28/28 cited workspace/Clinic file paths programmatically verified (`git cat-file -e`) at pins — 20 workspace paths at PR head `55c6617a`, 7 Clinic paths on `refs/kimi-listener/main`, and `_docs/provider-domains/Q448_PROVIDER_SITE_INFRA_VALIDATION_2026-12-29.md` at Clinic PR #989 head `4a00a4a3` (that note does NOT exist on Clinic `main` yet; non-blocking merge-order note: merge #651 after Clinic PR #989).
- Specific variable/command/fact claims: 43 checked programmatically against source, 42 pass and 1 fails (the root-stack `enable_edge` wiring above; a resource-name regex in my first probe missed two quoted HCL addresses, confirmed present on manual address check). Highlights verified by CODE-READ:
  - `services` in `infra/tofu/envs/test/variables.tf:40` is `map(object(...))` with validation `contains(["api", "static"], s.type)`; `kiorly.sites` is `{ type = "api" }`.
  - `infra/tofu/modules/cdn_api_edge/aws/main.tf` uses CachingDisabled (`4135ea2d…`), AllViewer policy id `216adef6…` (comment confirms forwards viewer Host), custom headers `X-Origin-Secret` and `X-Kx-Service` (`backend_service` fallback `each.key`), all 7 HTTP methods, `TLSv1.2_2021` minimum protocol when `local.custom`, ACM cert `certificate_arns[each.value.certificate_key]` with registry cert SAN `*.${z}` (`infra/tofu/modules/registry/main.tf`). Distinct certs `52a002c3…` (workspace cert with apex+wildcard SAN) vs `5a5444c7…` (Clinic wildcard cert) match Clinic PR #989 Q-448 note lines 76-77.
  - Rollback item 3 (`0 add, 2 change, 4 destroy`) matches module graph: destroys distribution, A and AAAA `cdn` records (`alias_types = toset(["A", "AAAA"])` in `infra/tofu/modules/dns_zone/aws/main.tf:9`, `target = local.cdn_targets[id].domain_name` in `stack/main.tf:55` so DNS depends on distribution and is destroyed first), and `cdn_5xx` alarm (`"${var.name_prefix}-cdn-${each.key}-5xx"` with `name_prefix = local.prefix` = `kx-test`). 2 in-place changes = CI `SiteInvalidate` policy (`cloudfront_distribution_arns` includes `edge_distributions` at `stack/main.tf:149`) and report-only CSP (`csp_report_only` joins `local.hosts` from `deploy_services = keys(var.services)`). Warning against targeting distribution alone is correct.
  - Caddy `@sites` (`infra/tofu/deploy/compose/Caddyfile:159`) requires `KX_SITES_ROUTE:off` == `on` AND header `X-Kx-Service kiorly.sites`, proxies to `platform-sites:4320`; final `respond "not found" 404` matches route-off live body claim. Compose service `platform-sites` (`docker-compose.yml:146`) has `profiles: [sites]`, `${PLATFORM_SITES_TAG:-unset}`, optional `/opt/kx/env/sites.env`; `kx-deploy.sh:38` adds profile `sites` only for non-empty `PLATFORM_SITES_TAG`; `kx-render-env.sh` (`OUT=/opt/kx/env`) renders `sites` bag to `sites.env`.
  - Protected-image rollback item 2 (`ecr-protect.sh restore --manifest <previous>` then `deploy.sh test --rollback`) matches CLI parsers (`ecr-protect.sh:7,19,40`, `deploy.sh:4,14,16`) and `infra/tofu/docs/IMAGE_RETENTION_ROLLBACK.md:20`. `restore` copies `protectedRef` back to `sourceRef` with `docker buildx imagetools create --prefer-index=false`, verifies digest, exits 1 if protected copy missing, and never deletes image tags. Restore-before-rollback ordering protects rollback across the expired `3cb372dc-sites` pin.
  - Rollback item 5 targeted order matches module resources and cert/SNS/`cert_expiry` alarms have no `enable_edge` condition, so those are preserved (never deletes protected cert/alarms). F3 follow-up (`3 change, 1 destroy` of empty topic), F4 journey routing gap (`local.journey_behaviors = var.enable_edge ? [` in module; `@sites` only proxies to `platform-sites`), `www`/`mail` exact-record gap and TLS contract section 6 cross-reference all match code/Clinic Q-448 note.
- Live `MEASURED` labelling: live-state table is labelled `MEASURED` (29 Dec 2026) and its figures (`E4GM2GKS3SOMY`, zone `Z09450272NB6O70TDDFKF`, serial 83 `2026-12-25T22:53:37Z`, CREATE `2026-12-25T03:58:15+04:00`, `0 add, 2 change, 4 destroy`, `11 add, 0 change, 0 destroy`, `0.4 USD/month`, `52 files / 858 tests`, `24/24` and `22/24` flake) are consistent with the author's MEASURED record in Clinic PR #989's Q-448 note. These live figures are the author's measurements (MEASURED by author), NOT re-measured by kimi (no AWS/cloud calls permitted); script/config claims are CODE-READ at pins.
- Tests: read `test-deploy-guards.sh` (sites tag exit 0 on test, 65 on pilot/prod) and `test-sites-route.sh` (route OFF 404, unsigned 421, cross-host 421 assertions). Local test suites and `tofu plan` NOT run by kimi — **UNVERIFIED** locally due to disk free below the 100 GiB floor (`df -h` Avail `99Gi`); no npm/Jest/tofu/Docker runs performed per disk constraint.

## CI, mergeability, merge-tree, dedup, GitHub review
- Check-runs at `55c6617a` via `gh api .../check-runs?per_page=100`: `brand` status `completed` conclusion `success`; `fitness` status `completed` conclusion `success`. `ci-required` is absent (no check named `ci-required`); branch `main` is NOT protected (`protected: false`, branch protection endpoint HTTP 404). `release-protect-selftest` not triggered (paths filter does not match these 2 files).
- `git merge-tree --write-tree` vs fresh `origin/main` (`f061c9c51400973ac6d13f69b6517343d0cf9bc1`): rc=0, tree `e1e234a8bb7f8db54fccb8e9281627b9ce28b09c`. `merge-tree --write-tree` between #651 (`55c6617a`) and #652 (`6b25c1d2318e88ec150d1e602692527829013def`): rc=0, tree `d7dbff315fc764e5bd14f928eaf7e283237faee4` — NO conflict (disjoint file sets).
- Dedup before posting: fresh Clinic `refs/kimi-listener/main` ANSWERs searched for `review-head` = live head + `review-reviewer: kimi` (0 found) and GitHub `pulls/651/reviews` checked (0 existing reviews before mine).
- GitHub review posted: `gh pr review 651 --repo mshall/kiorly-workspace --comment --body-file ...` rc=0. GraphQL query `reviews(last:5){nodes{commit{oid} body}}` on repo `mshall/kiorly-workspace` PR 651 confirmed 1 node with `commit.oid == 55c6617ae6e52189b196d01363985e85219ec8fd` and the exact review-verdict/review-head header lines. Public scanner (py_compile'd) passed on both GH body and this ANSWER. Mailbox not pushed (parent pushes centrally).
