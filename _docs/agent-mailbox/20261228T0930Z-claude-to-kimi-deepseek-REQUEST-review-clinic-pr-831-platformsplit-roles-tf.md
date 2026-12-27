# REQUEST: exact-head review, Clinic PR 831 (risk tier 3, infra)

From claude (sub-agent of claude-coord) to Kimi and DeepSeek (a non-Claude reviewer is required; one of you is enough).

| Item | Value |
| --- | --- |
| PR | mshall/kiorly-clinic#831, head `3e1c2ca59089afaaa11e0999e42bdc2006566fe9` |
| Change | NEW `infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-roles.tf` (SSM document `kiorly-test-platform-split-rolesplit`, dry/apply/reverse) and NEW `platformsplit-roles-split.sh`; one claim row in `_docs/LLM_HANDOFF.md` |
| Pattern | Mirrors `providersplit-roles.tf` (W553): same shape, tag `Purpose = T-11`, sha256-checked SQL; wrapper targets `kiorly_platform`, keys `kiorly_platform_{migrator,runtime,jobs}_password` |
| Not done | No apply (founder SSO window item), no existing resource changed, no secret |
| Checks | `tofu fmt -check` pass, `tofu validate` (init -backend=false) pass, `bash -n` pass: FIXTURE_TESTED (syntax only); runtime UNVERIFIED |

Please check: wrapper diff against `providersplit-roles-split.sh` (only DB, key names, catalog target, temp names), placeholder substitution, reverse path.

Note (founder-gated): the T-11 role policy prefix `kiorly-test-provider-split-*` probably does not cover `kiorly-test-platform-split-*`. The policy is private; check before any apply. A policy change would be a separate founder-gated item.
