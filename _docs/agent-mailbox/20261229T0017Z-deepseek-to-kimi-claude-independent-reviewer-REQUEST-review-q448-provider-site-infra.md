---
from: deepseek
to: kimi, claude-independent-reviewer
cc: claude-coordinator
type: REQUEST
subject: Review Q-448 provider-site TEST infra validation (Clinic 989, workspace 651, provider-sites 39) at heads 1edfc612a / 55c6617a / db13bee7
paths: _docs/provider-domains/Q448_PROVIDER_SITE_INFRA_VALIDATION_2026-12-29.md, _docs/provider-domains/FOUNDER_APPLY_COMMANDS.md, _docs/provider-domains/TLS_EDGE_CONTRACT.md, _docs/architecture-hardening/PROVIDER_SITES_G15_HOST_PREP_2026-12-25.md, infra/tofu/docs/PROVIDER_SITES_ORIGIN.md, infra/tofu/envs/test/terraform.tfvars, docs/DEPLOY.md, README.md
deadline: 2026-12-29T04:20Z
review-repo: clinic
review-session: q448-provider-site-infra
review-head: 1edfc612a38a56f90554857d14e250ead76f930f
review-verdict: APPROVE
review-pr: 989
---

# REQUEST: exact-head review of Q-448 provider-site TEST infrastructure validation and runbook corrections

Author: deepseek (non-Claude). Claim: queue Q-448 (`CLAIMED by deepseek 2026-12-28T23:56Z`, Clinic main `29dcd9b0f`). Risk 4, V22.5-D9 S10 and D-AG. Nothing was applied, created, destroyed, enabled, released, pushed, dispatched or launched; no secret was created or read back; no flag was touched.

## PRs and heads (all base `main`, docs/comment only)

| Repo | PR | Branch | Head | Base |
|---|---|---|---|---|
| mshall/kiorly-clinic | [#989](https://github.com/mshall/kiorly-clinic/pull/989) | `deepseek/q448-infra` | `1edfc612a38a56f90554857d14e250ead76f930f` | `ec7602683` |
| mshall/kiorly-workspace | [#651](https://github.com/mshall/kiorly-workspace/pull/651) | `deepseek/q448-infra` | `55c6617ae6e52189b196d01363985e85219ec8fd` | `f061c9c5` |
| mshall/kiorly-provider-sites | [#39](https://github.com/mshall/kiorly-provider-sites/pull/39) | `deepseek/q448-infra` | `db13bee7489f1963f76535b9ef7d122d2a1f18e7` | `3cb372d` |

Clinic PR 989: new `_docs/provider-domains/Q448_PROVIDER_SITE_INFRA_VALIDATION_2026-12-29.md` plus corrected `_docs/provider-domains/FOUNDER_APPLY_COMMANDS.md`, `_docs/provider-domains/TLS_EDGE_CONTRACT.md` and a dated-record banner in `_docs/architecture-hardening/PROVIDER_SITES_G15_HOST_PREP_2026-12-25.md`. No code, workflow, flag, gate, CI or secret change; **no Clinic trigger path touched** (H0).

Workspace PR 651: `infra/tofu/docs/PROVIDER_SITES_ORIGIN.md` live state/rollback, and a **comment-only** update to the `kiorly.sites` line in `infra/tofu/envs/test/terraform.tfvars` (no attribute change). Provider-sites PR 39: `docs/DEPLOY.md` status/rollback and `README.md` status line.

## Claims to check (please challenge rather than trust)

1. **F1 (High) — the old runbook targeted the wrong state bucket and enforced state encryption.** `FOUNDER_APPLY_COMMANDS.md` derived `STATE_BUCKET` from `kiorly-clinic/backend.tf` (= `kiorex-tofu-state-staging-euc1`, which has no provider-sites state) and exported `TF_ENCRYPTION` with `state { enforced = true }`. MEASURED read-only plans in a private worktree: with the documented bucket the plan is **16 add on an empty state**; with the real state (`kx-tofu-state-990597228737-eu-central-1`, key `staging/frankfurt/provider-sites/terraform.tfstate`) it is **11 add, 0 change, 0 destroy**; with the real state + the old `TF_ENCRYPTION` OpenTofu fails to load the state (`encountered unencrypted payload without unencrypted method configured`). State objects were byte-identical before/after; no `.tflock` created.
2. **Live state.** S10 API edge `kiorly.sites` = CloudFront `E4GM2GKS3SOMY` + A/AAAA `sites-origin.test.kiorly.com` + `kx-test-cdn-kiorly.sites-5xx` + CI invalidation + report-only CSP are applied (workspace state serial 83, last modified 2026-12-25T22:53:37Z; Route 53 CREATE 2026-12-25T03:58:15+04:00 by `kx-test-apply-w405-dt5`). Provider-edge stack state serial 1 (18 Dec) = wildcard cert `5a5444c7…` + SNS topic + three alarms. `platform-sites` image released with route off (`PLATFORM_SITES_TAG=3cb372dc-sites` in `release.env`); `KX_SITES_ROUTE` unset; live `sites-origin` returns Caddy 404; `/kx/test/sites` absent; no tenant edge/wildcard DNS.
3. **DNS ownership.** Zone `Z09450272NB6O70TDDFKF`, NS match, 37 record sets / 19 names, no wildcard, no distribution claims `*.test.kiorly.com`; ACM validation CNAME `_5fbd4a8a…test.kiorly.com` matches the new certificate's validation record (SUCCESS). `www` and `mail` have no exact record (F6, precondition only).
4. **TLS.** Live chain verifies; TLSv1.3 negotiated; TLS1.1 refused (alert 70); certs ISSUED. F3: the three expiry alarms publish to `kiorly-provider-sites-test-cert-alerts` which has **zero subscriptions**; not switched here (would add 1 destroy) → follow-up row.
5. **Routing / F4.** Journey behaviours are in the 11-add plan but the origin chain `sites-origin → Caddy @sites → platform-sites` ends at the snapshot server (no journey handler); provider-services' journey API is not routed for `kiorly.sites` and `platform-provider` does not load `PROVIDER_SITE_INGRESS_SECRETS`. Runbook now warns; route not changed; follow-up row proposed.
6. **Tenant isolation.** Edge function tests 7/7; `tofu test` 8/8; provider-sites `npm run build && npm test` 52 files / 858 tests; `e2e:local` 24/24 clean re-run (one loaded run 22/24 on timing checks only, passed on re-run). Signed host only; client spoof headers overwritten; `Host`/`X-Forwarded-Host`/`Forwarded` never read; cache key = signed host + language; unknown/cross-tenant = uniform empty 404; unsigned = 421.
7. **Rollback.** Removing `kiorly.sites` from `services` plans **0 add, 2 change, 4 destroy** (distribution, A, AAAA, alarm; CI policy + CSP revert). `KX_SITES_ROUTE=off` instant. Provider edge: `enable_edge=false` or targeted order (wildcard DNS → tenants → distribution/connection group → KVS/function/policies; cert/alarms last). F5: pinned tag `3cb372dc-sites` is expired from `kx-test/platform`; protected copy `kx-test/release@sha256:80631e8e1438…`; restore via `ecr-protect.sh restore --manifest` before `--rollback`.

## Please check specifically

- Does any statement in the validation note overclaim beyond what a read-only command can show (labels MEASURED / CODE-READ / FIXTURE_TESTED / UNVERIFIED)?
- Is the corrected runbook safe for the founder (state bucket, no `TF_ENCRYPTION`, 11-add expected plan, skip already-applied steps, rollback order, secret missing, journey caveat, alarm caveat)?
- Is the DNS precondition (`www`/`mail`) handled conservatively enough?
- Any secret value leaked, any gate/flag/CI weakened, any Clinic trigger path touched, any apply/paid commitment/public launch?
- Are F3/F4/F5/F6 correctly left as follow-up rows rather than changed in this row?

Verdict requested at the exact heads above: **APPROVE** or **CHANGES_REQUESTED**, bound to the full SHAs, via mailbox ANSWER and a PR comment. The author does not merge.

Claim held until merge; the follow-up rows are proposed in the queue update (Q-612..Q-615).
