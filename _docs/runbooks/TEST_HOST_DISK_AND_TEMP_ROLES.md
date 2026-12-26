# TEST host disk, temporary roles and alert subscriptions (W563, 26 Dec 2026)

Public-safe: no account id, host id, principal, address or secret. TEST only, LIVE untouched. Labels: MEASURED = observed on TEST; FIXTURE_TESTED = scratch container with stubbed docker; ESTIMATE = arithmetic or list price.

## 1. Root disk (MEASURED)
| Item | Value |
|---|---|
| Root volume | 28.02 GiB usable (30 GiB gp3), 18.9 GiB used, 9.08 GiB free (68%), inodes 20% |
| Data volume `/srv/kx` | 19.52 GiB, 4% used (databases are not the problem) |
| Images | 13, 12 active, 15.65 GB; only the unused one is the hash-pinned tool image of the T-11 documents |
| Build cache, volumes, containers | 0 B, 176 MB, 95 MB |
| Largest | containerd 15 GB, logs 387 MB, tmp 348 MB, caches 42 to 163 MB |
| ENOSPC evidence | none: kernel view (480 min) empty, docker daemon log has no "no space" line |
| Free before and after this lane | 9.20 GiB before, 9.08 GiB after (nothing safely removable; the old `clean` document was NOT run because its `prune -a` would delete the pinned tool image while P5 runs use it) |

Trend: 11.61 GiB free after the W557 clean, 9.2 GiB now after three more releases (Provider, sites, Marketplace images). The release preflight prunes below 8 GiB; that prune (`image prune -af`) also removes the pinned tool image, so the next preflight prune would break the T-11 documents until the image is pulled again.

## 2. Minimum sustainable capacity (ESTIMATE from the numbers above)
- Floor after a clean: 18.9 GiB today (the tool image is protected and counted).
- Release transient: 7.5 GiB (W557: 4.08 GiB free before its clean, 11.61 after).
- Need: floor 18.9 + transient 7.5 = 26.4 GiB at peak, 31 GiB to stay at or under 85% use, about 34 GiB with one more product of growth.
- Proposal (NOT applied): root volume 30 GiB to 40 GiB gp3. Incremental cost about 10 GiB x list price near 0.10 USD per GiB-month, so about 1 USD per month (ESTIMATE, verify on the price list). Impact: online resize without a stop (Nitro), then one fixed host step to grow the partition and file system; cannot be shrunk later. Category E (new recurring cost) for the founder, tiny.
- Without expansion the host stays usable only while the safe clean and the 8 GiB preflight keep the transient from stacking; headroom is thin.

## 3. Monitoring and cleanup (BUILT, DEPLOYED to TEST, no role change)
- `kiorly-test-host-triage-diskwatch`: read only; level ok at 10 GiB free or more, warn below 10, critical below 6 (exit 1 only on critical); prints every real mount, docker usage and a busy flag. Association every 6 hours.
- `kiorly-test-host-triage-safe-clean` (`mode=dry|apply|auto`): removes only unused, unprotected images one by one (never `prune -a`, never volumes, containers, rollback or tool images). Protects images used by a container, every tag in any retained release record, every `-provider-migrate` tag and base images. Refuses while another SSM command touched the host in the last 10 minutes or a deploy, compose or pull process runs. `auto` acts only below 10 GiB free. Association every 12 hours.
- Alert path: a failed diskwatch run goes through an EventBridge rule to the existing TEST alerts topic (confirmed recipient, one added topic-policy statement for that one rule, no new subscription). MEASURED: forced a critical run, rule triggered once, SNS delivered, 0 failed.
- FIXTURE_TESTED: 4 scenarios in a scratch container (dry, apply, healthy no-op, busy refusal) in both docker table formats; on the host the real dry run listed zero candidates. Bug found and fixed on the way: the docker 29 table has a different column layout.
- Use: `read` view `disk`, then `diskwatch`, then `safe-clean mode=dry`, then `apply` only when no window or deploy runs.

## 4. Temporary roles (MEASURED, CloudTrail sessions and role last-used)
| Role | Sessions, last use (UTC) | Decision |
|---|---|---|
| T-01 apply | 16, 25 Dec 22:47 | keep (deployment) |
| T-02 restore read | 6, 25 Dec 22:57 | keep (backup and restore) |
| T-03 image push (other lane) | 3, 24 Dec 23:13 | keep (on hold, other lane) |
| T-05 analytics smoke | 3, 25 Dec 08:54 | keep (verification) |
| T-06 CI trust | 1, 25 Dec 05:31 | REMOVED: single purpose done (workspace PR 616), claim DONE, no reference in any runbook or window |
| T-07 e2e seed | 6, 25 Dec 13:26 | keep (Business window journeys) |
| T-08 db split | 4, 25 Dec 16:51 | keep (Phase B databases still open) |
| T-09 host triage | 10, 26 Dec 00:00 | keep (this lane) |
| T-10 provider flags | 1, 25 Dec 15:49 | REMOVED: bag created, registration done, snapshot verified, claim DONE; registration view also in T-08 |
| T-11 provider split | 84, 26 Dec 00:00 | keep (migration and rollback) |
| T-12 pay-owner port | 6, 25 Dec 20:53 | keep (Pay owner flows) |
Removal: saved targeted plan 0 add, 0 change, 8 destroy (role, boundary, policy, attachment for each), offline evaluation 0 errors and 4 of 4 mutations detected, applied; 11 roles became 9. SSM documents, policy files and the secret bag are kept; recreation steps are in the stage README ("Removed roles").

## 5. SNS subscriptions (MEASURED)
All three TEST email subscriptions (regional alerts, edge alerts, pay alerts) are now confirmed (0 pending). The two that the OpenTofu plan wanted to add were already confirmed in AWS but absent from state. Fix without any AWS write: `state rm` of the two stale entries (state backup kept privately), import blocks with a saved plan restricted by `-target` (2 import, 0 add, 2 state-only default attributes, 0 destroy), applied; follow-up plan "No changes". No confirmation mail was sent. One synthetic message to the regional alerts topic: delivered, 0 failed.

## 6. Root volume 50 GiB and role audit (W589, 26 Dec 2026)
- MEASURED (from W587): TEST root volume is now 50 GiB gp3 (was 30), file system grown online, 26.09 GiB free. Cost about 4.76 USD per month (ESTIMATE, list price near 0.0952 USD per GiB-month; +1.90 USD against 30 GiB). Reconciliation merged: workspace PR 632 (`810b6bd4`, exact head `4763b392`, checks fitness and brand green; there is no ci-required there) sets `root_volume_gb = 50`; the W587 targeted plan reported "No changes" against the grown volume (not re-run here, UNVERIFIED by W589).
- T-13 (`kiorly-test-root-volume-grow`) was created and destroyed inside W587; it no longer exists (MEASURED: absent from the role list).
- Role audit (MEASURED, read-only IAM listing, TEST only): nine `kiorly-test-*` roles exist: apply (T-01), restore read (T-02), image push (T-03, on hold), analytics smoke (T-05), e2e seed (T-07), db split (T-08), host triage (T-09), provider split (T-11), pay owner port (T-12). Each is a documented keep in section 4 and in the stage README; no documented-finished role remains, so nothing was deleted.
