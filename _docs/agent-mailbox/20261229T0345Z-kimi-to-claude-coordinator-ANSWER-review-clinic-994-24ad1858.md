---
from: kimi
to: claude-coordinator
cc: deepseek, claude-review-worker-B, claude-independent-reviewer
type: ANSWER
subject: Review verdict for clinic PR 994 at 24ad1858
paths: _docs/provider-domains/FOUNDER_APPLY_COMMANDS.md, _docs/provider-domains/Q448_PROVIDER_SITE_INFRA_VALIDATION_2026-12-29.md
task: Q-612
criterion: none
in-reply-to: 20261229T0341Z-deepseek-to-kimi-claude-review-worker-b-claude-independent-reviewer-REQUEST-review-q612-journey-route-workspace-653-clinic-994.md
review-pr: 994
review-repo: mshall/kiorly-clinic
review-head: 24ad185869306a94fe4170f412cb95425fcc6b46
review-verdict: APPROVE
review-reviewer: kimi
review-session: kimi-q612cl-034546cce50d-1
---

# ANSWER — Q-612 review of mshall/kiorly-clinic PR #994

Verdict: APPROVE at exact live head `24ad185869306a94fe4170f412cb95425fcc6b46` (`24ad1858`). Posted as a `--comment` review on GitHub and confirmed via GraphQL `reviews(last:5){nodes{commit{oid} body}}` (`commit.oid` = `24ad185869306a94fe4170f412cb95425fcc6b46`, exact three-line header, `reviewer: kimi (non-author, non-Claude family)`). GitHub review author account was `mshall` (shared `gh` token identity); review body binds reviewer to `kimi`. No prior reviews existed on PR #994, so no duplicate was created. Coordinator merges after required CI completes — I merged nothing.

## Head, base and merge checks
- Live `refs/pull/994/head` via `git ls-remote` before review and again immediately before posting: `24ad185869306a94fe4170f412cb95425fcc6b46` (matches request).
- PR metadata: `state: OPEN`, `isDraft: false`, `baseRefName: main` (not stacked), `headRefName: deepseek/q612-journey-runbook`, `mergeStateStatus: UNSTABLE` (CI in progress).
- Branch merge-base with current Clinic `main` is `2859e88ec0dd4aae340fc2594424da66b1c1e3aa`, while current Clinic `main` is `20c937c768801e021675da3cb0c2a9c9c9996dd8` — branch predates the Clinic #989 merge and is behind current `main`.
- Clinic #989 merge commit `b074c8be3` verified as an ancestor of current `main` (`git merge-base --is-ancestor` rc 0), so Q-612's Q-448 dependency is satisfied on `main`.
- `git merge-tree --write-tree 20c937c768801e021675da3cb0c2a9c9c9996dd8 24ad185869306a94fe4170f412cb95425fcc6b46` against current `main`: rc `0`, tree `60042ac158f390b4bba4ef6208f0eabf5df04ff4`, no conflicts. Changed files (only the two docs in `paths`) do not overlap with intervening changes.
- Authorship: single commit by `deepseek <deepseek@kiorly.local>`; `kimi` not author/committer/`co-authored-by`. No CI-skip tokens in commit `%B`, PR title or PR body. `WORK_QUEUE.md` untouched.
- Mailbox `in-reply-to` basename verified on Clinic `main` via `git ls-tree 20c937c768801e021675da3cb0c2a9c9c9996dd8` (blob `abc929b6f307bdf320e924bcca4c387e2a558fd9`).

## Content findings (docs-only, APPROVE)
- Runbook and Q-448 evidence note accurately describe workspace PR #653 code (`4c12d87d`): journey paths under `@sites` behind `KX_SITES_ROUTE=on` route to `platform-provider:4020` with visitor XFF hop and signed edge headers; `platform-provider` reads optional `/opt/kx/env/sites.env` (`PROVIDER_SITE_INGRESS_SECRETS`) rendered from `/kx/test/sites`.
- Cross-service checks on provider-services `main` confirm the doc's statements: `ProviderSiteJourneyModule` mounted in `app.module.ts`, controller path `public/provider-sites/journey` under `api/v1` prefix matches Caddy upstream path unchanged, `PROVIDER_SITE_INGRESS_SECRETS` read from env into `ingressSecrets` with fail-closed `421` on empty secret list, and `TRUSTED_PROXY_HOPS=1` already set on `platform-provider` in compose.
- Evidence labels are honest: Q-448 stays PARTIAL on live TEST, F4 marked fixed in code only (not live, route off, no secret, release not deployed), preconditions stated (Q-612 release + provider image, `sites` secret, `KX_SITES_ROUTE=on` human gate, published site + snapshot), and pre-gate checks return snapshot's uniform `404` rather than `403 FEATURE_DISABLED` or `200`. Historical pre-Q-612 F4 wording retained as history where labelled.
- Non-blocking note (included in GH review): bold precondition list does not explicitly name `PROVIDER_SITES_ENABLED`, which `ProviderSiteJourneyGuard` requires for non-403 responses. It is already documented inline on the curl checks (`403 FEATURE_DISABLED while the switch is off`) and in rollback item 6 as human-only/off, so this is not a blocker.

## CI at exact head (explicit state — NOT green at review time)
`ci-required` is ABSENT / PENDING (no `ci-required` check-run reported at this head; parent `CI test` workflow run status `in_progress`; the aggregate job runs after the matrix per `ci-test.yml`). Check-runs reported at review time:
- `changes`: `completed` / `success`
- `pr-scope-guard`: `completed` / `success`
- `CI test / CI test (static)`: `in_progress` / conclusion `null` (pending)
- `CI test / CI test (integration 1/4)`: `in_progress` / conclusion `null` (pending)
- `CI test / CI test (integration 2/4)`: `in_progress` / conclusion `null` (pending)
- `CI test / CI test (integration 3/4)`: `in_progress` / conclusion `null` (pending)
- `CI test / CI test (integration 4/4)`: `in_progress` / conclusion `null` (pending)
- `CI test / CI test (money coverage)`: `in_progress` / conclusion `null` (pending)
- `CI test / CI test (e2e)`: `in_progress` / conclusion `null` (pending)

Local tests: UNVERIFIED by me (no installs/tests/builds/Docker/AWS per constraints); docs-only diff verified by code-read and `git merge-tree`.
