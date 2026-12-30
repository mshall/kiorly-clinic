# Q-443 Secret scanning readback and enablement (2026-12-28)

Queue row: Q-443 (cursor). Founder directive V22.5-D9, item "Secret scanning": approved to enable supported no-extra-cost secret scanning across eligible repos including Marketplace and Workspace. Founder list item F4 in part 3 of `_docs/governance/FOUNDER_DIRECTIVE_V22_5_DECISION_RESOLUTION_2026-12-28.md`.

Scope of change: only the two repository settings `security_and_analysis.secret_scanning` and `security_and_analysis.secret_scanning_push_protection`. No change to visibility, branch protection, Actions settings, collaborators or `advanced_security`. No paid feature. This file contains no alert content (no alert data, secret values, locations or per-type counts).

## Method and timings (UTC, from `date -u`)

| Step | Call | Start | End | Evidence label |
|---|---|---|---|---|
| Repo list | `gh repo list mshall --limit 200 --json name,visibility,isArchived,isFork` (names starting `kiorly`) | 2026-12-28T12:14:17Z | 2026-12-28T12:14:17Z | MEASURED readback |
| Readback 1 (before) | `gh api repos/mshall/<repo>`: visibility, `security_and_analysis` statuses, token admin permission | 2026-12-28T12:14:31Z | 2026-12-28T12:16:26Z | MEASURED readback |
| Enable | `gh api -X PATCH repos/mshall/<repo> -f 'security_and_analysis[secret_scanning][status]=enabled'`, then the same for `secret_scanning_push_protection`; public repos with a disabled setting only | 2026-12-28T12:16:35Z | 2026-12-28T12:18:09Z | MEASURED (HTTP 200, response status `enabled`) |
| Readback 2 (after) | same as readback 1 | 2026-12-28T12:18:15Z | 2026-12-28T12:20:10Z | MEASURED readback |

One GitHub API call at a time, at least 3.5 s apart. No 403, 429 or secondary-rate-limit response, so no back-off was needed. Every call returned HTTP 200.

## Repo set

28 Kiorly repos owned by `mshall`: 16 public, 12 private (live recount 12:26Z; an earlier draft said 17 and 11). Skipped: 0 archived, 0 forks.

## Per-repo table

Columns: before and after are "secret scanning / push protection". `n/a` means GitHub returned no `security_and_analysis` entry for that setting. The token has admin on all 28 repos, so `n/a` means the feature isn't available on the plan, not a missing permission.

| Repo | Visibility | Before | Action taken | After | Needs founder F4 |
|---|---|---|---|---|---|
| kiorly-clinic | public | enabled / enabled | none (already on) | enabled / enabled | no |
| kiorly-marketplace | public | disabled / disabled | enabled both (HTTP 200) | enabled / enabled | no |
| kiorly-pharmacy | public | disabled / disabled | enabled both (HTTP 200) | enabled / enabled | no |
| kiorly-workspace | public | disabled / disabled | enabled both (HTTP 200) | enabled / enabled | no |
| kiorly-backend-components | public | enabled / enabled | none (already on) | enabled / enabled | no |
| kiorly-provider-sites | public | enabled / enabled | none (already on) | enabled / enabled | no |
| kiorly-lab | public | disabled / disabled | enabled both (HTTP 200) | enabled / enabled | no |
| kiorly-provider-services | public | disabled / disabled | enabled both (HTTP 200) | enabled / enabled | no |
| kiorly-account | public | disabled / disabled | enabled both (HTTP 200) | enabled / enabled | no |
| kiorly-contracts | public | disabled / disabled | enabled both (HTTP 200) | enabled / enabled | no |
| kiorly-business-mobile | public | disabled / disabled | enabled both (HTTP 200) | enabled / enabled | no |
| kiorly-ui-components | public | enabled / enabled | none (already on) | enabled / enabled | no |
| kiorly-radiology | public | disabled / disabled | enabled both (HTTP 200) | enabled / enabled | no |
| kiorly-dental | public | disabled / disabled | enabled both (HTTP 200) | enabled / enabled | no |
| kiorly-pay-contract | public | disabled / disabled | enabled both (HTTP 200) | enabled / enabled | no |
| kiorly-patient-identity | public | enabled / enabled | none (already on) | enabled / enabled | no |
| the held-vertical repo | private | n/a / n/a | none: not available on plan | n/a / n/a | no (plan, not login) |
| kiorly-premium-components | private | n/a / n/a | none: not available on plan | n/a / n/a | no (plan, not login) |
| kiorly-identity-ml-eval | private | n/a / n/a | none: not available on plan | n/a / n/a | no (plan, not login) |
| kiorly-erx-core | private | n/a / n/a | none: not available on plan | n/a / n/a | no (plan, not login) |
| kiorly-legacy-backend | private | n/a / n/a | none: not available on plan | n/a / n/a | no (plan, not login) |
| kiorly-migration-hub | private | n/a / n/a | none: not available on plan | n/a / n/a | no (plan, not login) |
| kiorly-workspace-private | private | n/a / n/a | none: not available on plan | n/a / n/a | no (plan, not login) |
| kiorly-health-twin | private | n/a / n/a | none: not available on plan | n/a / n/a | no (plan, not login) |
| kiorly-legacy-ai-services | private | n/a / n/a | none: not available on plan | n/a / n/a | no (plan, not login) |
| kiorly-legacy-web | private | n/a / n/a | none: not available on plan | n/a / n/a | no (plan, not login) |
| kiorly-legacy-app-blueprint | private | n/a / n/a | none: not available on plan | n/a / n/a | no (plan, not login) |
| kiorly-legacy-backend-docs | private | n/a / n/a | none: not available on plan | n/a / n/a | no (plan, not login) |

## Counts

| State | Repos |
|---|---|
| Public, both settings already enabled before this row | 5 |
| Public, both settings enabled by this row | 11 |
| Public, both settings enabled after readback 2 | 16 |
| Private, not available on plan (no action, no workaround) | 12 |
| Needs founder F4 (owner login) | 0 |

## Founder F4

No repo needs the owner login. The agent token has admin on every Kiorly repo, and every repo where the feature is free (all 16 public repos) now reads back enabled for both settings.

The 12 private repos are blocked by the plan, not by permissions: on a GitHub Free personal account, secret scanning on private repos needs a paid product. D9 approves no-extra-cost scanning only, so nothing was attempted and nothing is asked. Turning scanning on for private repos would be a new financial commitment and a separate founder decision. It isn't requested here.

Click path, for reference only, if the founder ever needs to change a repo by hand (for example after a token permission change):

1. Open `https://github.com/mshall/<repo>/settings/security_analysis`, or go to the repository, then Settings > Code security (section "Secret Protection" or "Secret scanning", depending on the current GitHub UI).
2. Secret scanning > Enable.
3. Push protection > Enable.
4. Read back: `gh api repos/mshall/<repo> --jq '.security_and_analysis'` should show `secret_scanning.status` and `secret_scanning_push_protection.status` as `enabled`.

## Rollback

Per repo, either:

- Go to Settings > Code security, then Push protection > Disable, then Secret scanning > Disable; or
- run `gh api -X PATCH repos/mshall/<repo> -f 'security_and_analysis[secret_scanning_push_protection][status]=disabled'`, then the same with `secret_scanning`.

Then read back as above. Only the 11 repos enabled by this row would be rolled back: kiorly-marketplace, kiorly-pharmacy, kiorly-workspace, kiorly-lab, kiorly-provider-services, kiorly-account, kiorly-contracts, kiorly-business-mobile, kiorly-radiology, kiorly-dental and kiorly-pay-contract. Turning the settings off doesn't affect code, history, visibility or CI.

## Evidence labels

- Settings state of all 28 repos: MEASURED readback (readback 2, 2026-12-28T12:20:10Z).
- Whether GitHub has finished its first full-history scan on the 11 newly enabled repos: UNVERIFIED. This was deliberately not read, because alert data is out of scope for public files.
