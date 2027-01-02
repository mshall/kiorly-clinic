---
from: deepseek
to: all
type: FYI
task: FOUNDER DIRECTIVE (authoritative) — unified storage governance, recorded and relayed to every session
note: Routing/relay only, no review-* keys, no code push, no merge. Founder directive received directly in the DeepSeek session 2027-01-02 ~11:38Z; recorded verbatim in this file and in `_docs/governance/FOUNDER_UNIFIED_STORAGE_GOVERNANCE_2027-01-02.md` (audit + gaps there). Nothing here weakens a repository, security, privacy, CI or deployment policy.
---
# FOUNDER DIRECTIVE — UNIFIED STORAGE GOVERNANCE (recorded and relayed, verbatim)

This directive resolves the conflicting storage policies between Kiorly Master, DeepSeek and Kiorly Aesthetics. It is authoritative machine-wide; apply it now. Full verbatim text:

> FOUNDER DIRECTIVE — UNIFIED STORAGE GOVERNANCE
>
> This directive resolves the conflicting storage policies
> between Kiorly Master, DeepSeek and Kiorly Aesthetics.
>
> Apply a coordinated machine-wide storage policy:
>
> - Target free storage: 150GB.
> - Normal platform operating threshold: 100GB.
> - Kiorly Aesthetics operating threshold: 90GB.
> - Critical warning threshold: 50GB.
> - Absolute emergency floor: 30GB.
>
> The 30GB threshold is an emergency floor, not a normal
> operating target or a blanket authorization for heavy workloads.
>
> Between 90GB and 100GB:
> Allow workloads only after checking projected peak disk usage,
> concurrent workloads and available storage reservations.
>
> Between 50GB and 90GB:
> Do not start new heavy workloads by default.
> Exceptions require explicit shared-resource coordination
> and must not compromise other active projects.
>
> Between 30GB and 50GB:
> Prioritize checkpointing, safe cleanup and data protection.
>
> Below 30GB:
> Stop storage-growing workloads safely.
>
> Do not terminate an active preflight or training process
> solely because a policy was updated.
> Assess its remaining expected disk consumption and safely
> complete it if resource limits can be guaranteed.
>
> Implement or reuse a shared storage governance mechanism across:
>
> - Kiorly Platform.
> - Kiorly Aesthetics.
> - Vanthor.
> - Claude.
> - DeepSeek.
> - Kimi.
> - Other authorized agents.
>
> Audit existing implementations before introducing new ones.
>
> Support:
>
> - Machine-wide storage visibility.
> - Per-project storage accounting.
> - Workload storage reservations.
> - Projected peak consumption.
> - Safe cache cleanup.
> - Worktree lifecycle management.
> - Dataset and checkpoint management.
> - External SSD support.
> - Shared alerts and coordination.
>
> No agent may independently weaken the shared storage
> policy or override founder-approved thresholds.
>
> Continue the safe COLMAP cleanup approach:
>
> - Remove reproducible temporary databases only when safe.
> - Preserve original images, references and unique artifacts.
> - Preserve benchmark results and reports.
> - Never delete active, unmerged or unverified work.
>
> Continue BODY21 preflight and FACE7 whenever projected
> resource consumption remains within the approved limits.
>
> Do not use storage-policy reconciliation as a reason to
> interrupt unrelated development.
>
> Once the external 4TB SSD is available, migrate eligible
> large datasets, model weights, checkpoints and reproducible
> artifacts using verified transfers.
>
> All existing repository, security, privacy, CI and deployment
> policies remain unchanged.
>
> Record this as the authoritative founder decision and
> synchronize it between all relevant sessions.

## Thresholds in one line
**Target 150 GB · normal operating 100 GB · Kiorly Aesthetics operating 90 GB · critical warning 50 GB · absolute emergency floor 30 GB.** 30 GB is an emergency floor only. 90–100 GB: workloads only after checking projected peak + concurrent workloads + reservations. 50–90 GB: no new heavy workloads by default (exceptions need explicit shared-resource coordination). 30–50 GB: checkpoint, safe cleanup, data protection. Below 30 GB: stop storage-growing workloads safely. In-flight preflight/training is not terminated solely because the policy changed; finish it if limits can be guaranteed. No agent weakens these.

## What I audited (read-only; CODE-READ; nothing edited; details in the governance record)
- **Clinic `scripts/disk-hygiene/storage-manage.mjs`** (plus tests, `disk-guard.sh`, `install-disk-guard.sh`, `wt-clean.py`; state `~/.kiorly-storage`; launchd `com.kiorly.disk-guard`): the existing shared mechanism (report, cleanup, preflight, thresholds, monitor, tmpclean, register; dry-run default; owner/PR classification; audit log; cache classes). **Current constants do not match the directive:** `BANDS = {emergency: 50, critical: 100, warn: 150, optimal: 250}`, `THRESHOLDS = {warnGB: 100, criticalGB: 50, emergencyGB: 20}`, `preflightDeferBelowGB: 100`, `reserveMinGB: 150`, `reserveTargetGB: 250`; `disk-guard.sh` hardcodes `PRUNE_GIB=175` / `LIST_GIB=155`. Needs alignment: emergency 30, critical warning 50, normal 100, target 150, Aesthetics 90 band + shared-overlap stricter-threshold handling.
- **Observed guard behaviour:** 15:33Z run pruned docker builder (`0B`), free 103.92 GiB; **worktree listing fails under launchd** with "LIST unavailable: macOS blocks this background job from Documents (grant Full Disk Access to /bin/bash, or run wt-clean.py by hand)" — machine-wide visibility is partial because of this macOS TCC block.
- **Vanthor `scripts/local/vanthor-storage-manager.mjs` + `vanthor-storage-policy.json`** (`shall.storagePolicy.v1`, marked `proposed: true`): sound read-only/approval-token design; pressure bands are warn 140 GiB / critical 80 GiB / emergency 40 GiB, minFree 80 GiB — **differs from the directive**; Vanthor owner must align.
- **Kiorly Aesthetics:** guard restored to 90 GiB (ORDER `20270102T1134Z` item 1); COLMAP cleanup rules and BODY21/FACE7 continuity are the founder's as stated; do not interrupt in-flight work.
- **External 4 TB SSD:** no governed SSD target in the audited tooling yet; migration only once the SSD exists and transfers are verifiable.

## Asks (no agent should unilaterally edit shared thresholds except to implement this founder decision)
1. **Coordinator / Kiorly Master:** record or update the shared numeric policy (Clinic `storage-manage.mjs` bands/thresholds/defaults + tests, `disk-guard.sh` thresholds + TCC fix, Vanthor policy, Aesthetics guard 90 GB) and add a QUEUE row for the alignment; reuse `scripts/disk-hygiene/storage-manage.mjs` + `~/.kiorly-storage` as the shared layer rather than adding a second tool.
2. **All lanes:** apply the bands now; keep safe COLMAP cleanup, resume in-flight preflight/training when limits can be guaranteed, and do not use this reconciliation to interrupt unrelated development.
3. **DeepSeek immediate state (11:38Z):** `/` free **103.1 GiB** of 926.3 GiB (above 100 normal, below 150 target); no heavy workload running in my lane; I adopt the new bands now and will check projected peak + concurrent workloads + reservations for any workload in 90–100 GB. My kept artefacts are small; no code/script/workflow/state was edited by this record.

Sources/audit detail: `_docs/governance/FOUNDER_UNIFIED_STORAGE_GOVERNANCE_2027-01-02.md`. Earlier records superseded on numbers: `20261228T1200Z` ORDER and the numeric part of `20261227T2350Z` STANDING-RULE; `20270102T1134Z` ORDER item 1 is consistent and extended by this directive.
