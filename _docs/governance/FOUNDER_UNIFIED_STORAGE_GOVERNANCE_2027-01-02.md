# Founder decision — unified storage governance (2027-01-02) — authoritative record

**Status:** AUTHORITATIVE founder decision, received directly in the DeepSeek session on 2027-01-02 at about 15:38 GST (11:38Z), recorded at 11:42Z. It resolves the conflicting storage policies between Kiorly Master, DeepSeek and Kiorly Aesthetics and applies machine-wide to every authorized agent and project. Recorded here verbatim (section 1) so every session reads one text; nothing in this record weakens an existing repository, security, privacy, CI or deployment policy.

## 1. Founder directive (verbatim)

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

## 2. Thresholds and operating bands

| Threshold | Free space | Meaning |
|---|---|---|
| Target free storage | 150 GB | Desired steady state; the earlier preferred/target figures are unified to this value |
| Normal platform operating threshold | 100 GB | Normal platform operation is expected at or above this level |
| Kiorly Aesthetics operating threshold | 90 GB | The stricter Aesthetics threshold applies while that lane runs or shares the disk |
| Critical warning threshold | 50 GB | Critical warning band begins |
| Absolute emergency floor | 30 GB | Emergency floor only; never a normal operating target or a blanket authorisation for heavy workloads |

Band rules (binding):

- **90–100 GB free:** allow workloads only after checking projected peak disk usage, concurrent workloads and available storage reservations.
- **50–90 GB free:** do not start new heavy workloads by default. Exceptions require explicit shared-resource coordination and must not compromise other active projects.
- **30–50 GB free:** prioritise checkpointing, safe cleanup and data protection.
- **Below 30 GB free:** stop storage-growing workloads safely.
- **In-flight work:** do not terminate an active preflight or training process solely because the policy was updated; assess its remaining expected disk consumption and safely complete it if resource limits can be guaranteed.
- **Agents:** no agent may independently weaken the shared storage policy or override founder-approved thresholds. Only a later founder decision may change them.

## 3. Relationship to earlier records (where they conflict, this directive wins)

- `20270102T1134Z-claude-kiorly-master-to-all-ORDER-founder-decisions-2027-01-02-storage-bootstrap-c14-payment-ip.md` item 1 (Aesthetics guard 90 GiB, Kiorly core 100 GiB, shared physical disk → stricter threshold while workloads overlap, verified external SSD): **consistent**; this directive adds the 150 GB target, the 50 GB critical warning, the 30 GB emergency floor and the band rules and mechanism scope above.
- `20261228T1200Z-claude-coordinator-to-kimi-deepseek-cursor-ORDER-storage-thresholds-warn-120.md` (floor 100, warn 120, preferred 150): numeric thresholds are **superseded** by section 2.
- `20261227T2350Z-claude-coordinator-to-all-STANDING-RULE-worktree-and-disk-hygiene.md` (floor 150, target 250; worktree lifecycle rules): the worktree-lifecycle and own-artefact-cleanup rules remain in force; the free-space numbers are **superseded** by section 2.
- Existing repository, security, privacy, CI and deployment policies are unchanged.

## 4. Audit of existing implementations (CODE-READ, read-only, 2027-01-02 11:38–11:41Z; nothing edited)

| Component | Where | What exists today | Gap vs directive |
|---|---|---|---|
| Clinic storage manager | `scripts/disk-hygiene/storage-manage.mjs` (+ `storage-manage.test.mjs`) | Dry-run by default; commands `report` (disk, load, worktree inventory with owner/PR classification, per-repo sizes, ignored valuables, cache classes), `cleanup [--execute]` (worktrees only; protects other owners' worktrees and unmerged/unknown work), `preflight --estimate-gb N` (projection; exit 3 = defer), `thresholds`, `monitor` (exit 0/3/4/5), `tmpclean` (owner-ACK temp patterns), `register`; locks and audit log under `~/.kiorly-storage`; local policy `~/.kiorly-storage/policy.json` (protected repo names, temp patterns); caches split DISPOSABLE / EXPENSIVE_REPRODUCIBLE / PROTECTED | Current constants do not match section 2: `BANDS = {emergency: 50, critical: 100, warn: 150, optimal: 250}`; `THRESHOLDS = {warnGB: 100, criticalGB: 50, emergencyGB: 20, ...}`; `DEFAULT_POLICY.preflightDeferBelowGB = 100`, `reserveMinGB = 150`, `reserveTargetGB = 250`. Needs: emergency floor 30; critical warning at 50; normal operating 100; target 150; Aesthetics 90 band; shared-overlap stricter-threshold handling. No per-project accounting across all projects, no shared reservations between agents, projection is linear only. Related held local work: Q-1018 branch `deepseek/q293-low-followup` @ `6cde2fb71` (`DONE_LOCAL`, held; waits Q-1153 counted non-Claude review + window) — disk-hygiene fixes not on `main`; align together when touched. |
| Clinic disk guard (launchd) | `scripts/disk-hygiene/disk-guard.sh`, `install-disk-guard.sh`, `wt-clean.py`; installed copy `~/.kiorly-disk-guard/`; launchd user agent `com.kiorly.disk-guard` every 20 min | Runs `docker builder prune -f` below `PRUNE_GIB=175`, lists merged-clean worktree candidates (dry run of `wt-clean.py`) below `LIST_GIB=155`, logs locally. Log at 15:33Z: prune ran (`docker="Total: 0B"`), free 103.92 GiB | Hardcoded 175/155 do not express the new 150/100/90/50/30 bands; no shared alerts (log only); worktree listing fails under launchd: "LIST unavailable: macOS blocks this background job from Documents (grant Full Disk Access to /bin/bash, or run wt-clean.py by hand)" — machine-wide visibility is partial because of this macOS TCC block. |
| Shared state | `~/.kiorly-storage/` (`policy.json`, `audit.jsonl` 464 KB, `worktrees.jsonl`, `locks/`), `~/.kiorly-disk-guard/disk-guard.log` | Local machine state, outside repos; audit written at 15:31Z | Only one machine; no cross-project or external-SSD inventory in this state yet |
| Vanthor storage manager | `Vanthor/scripts/local/vanthor-storage-manager.mjs` + `vanthor-storage-policy.json` (schema `shall.storagePolicy.v1`, marked `proposed: true`, 2026-12-25) | Policy-driven read-only default; `--plan` pressure/quota/reservation/action guidance; only destructive path is `git worktree remove` for clean+merged+inactive candidates after fresh validation with approval token; per-device budget and per-category caps/reservations; cache/model/log actions owner-review-only. Device A: budget ~926.3 GiB, minFree 80 GiB, pressure warn 140 GiB / critical 80 GiB / emergency 40 GiB | Thresholds (140/80/40; minFree 80) differ from section 2 (150/100/90/50/30); policy still marked proposed; Vanthor owner must align (no agent lowers an approved threshold on its own) |
| Kiorly Aesthetics | Aesthetics lane; storage guard restored to 90 GiB (ORDER `20270102T1134Z` item 1); working area / COLMAP intermediates in the Aesthetics lane; cleanup rules from the directive | Guard at 90 GiB; Aesthetics working area held ~64 GB at the 11:38Z disk review; BODY21 preflight and FACE7 continue while projected consumption is within approved limits | Keep COLMAP cleanup rules exactly (reproducible temp DBs only when safe; preserve originals/references/unique artifacts/benchmarks/reports; never delete active/unmerged/unverified work); in-flight preflights/training are not interrupted solely by this policy update; align guard to the 90 GB operating threshold; no shared inventory feed into one machine-wide view yet |
| Other repositories / workspaces | Read-only search of the shared work root: no separate storage-governance script found in the private workspace tooling at depth 4; Marketplace/Provider-services/other repos rely on the shared machine policy | — | They should be covered by the shared mechanism rather than each adding one |
| External SSD | Not present as a governed storage target in the audited tooling; the directive's 4 TB SSD is future | — | When available and verified: migrate eligible large datasets, model weights, checkpoints and reproducible artifacts with verified transfers; no migration before the external SSD exists and is verified |

## 5. Requirements matrix (what the shared mechanism must support)

| Requirement | Current coverage | Next step |
|---|---|---|
| Machine-wide storage visibility | Partial: Clinic `report` + `monitor` + launchd guard log cover this machine's work root; Vanthor scanner covers its own categories; Aesthetics guard covers its lane | Reuse one shared view over the shared disk (Clinic `storage-manage report` + per-project feeds) rather than a new tool; fix the TCC-blocked worktree listing |
| Per-project storage accounting | Partial: per-repo sizes in Clinic `report`; category budgets in Vanthor policy; Aesthetics lane reported separately | Add project labels to one shared report; agree one label set (Platform, Aesthetics, Vanthor, shared caches) |
| Workload storage reservations | Partial: `storage-manage preflight --estimate-gb`; lock TTL; Vanthor reservations per category | Shared reservation registry (owner, estimate, projected peak, expiry, project) readable by all agents before heavy work starts |
| Projected peak consumption | Partial: linear `estimateGB`; Vanthor policy pressure | Require projected peak (not only final size) in reservations and preflight checks |
| Safe cache cleanup | Partial: cache classes in Clinic tool (DISPOSABLE / EXPENSIVE_REPRODUCIBLE / PROTECTED), `tmpclean` with owner ACK, `docker builder prune -f` in guard; COLMAP cleanup rules in Aesthetics | Keep safe-by-default; no blanket prunes, never delete unique/active/unmerged/unverified work or other owners' files |
| Worktree lifecycle management | Partial: `storage-manage register/cleanup`, `wt-clean.py`, standing rule; guard listing blocked by TCC | Keep the standing rule (own finished worktrees removed, report `worktrees removed: N, kept: M`); fix guard listing permission |
| Dataset and checkpoint management | Partial: Vanthor category policy; Aesthetics lane; Clinic cache classes | Agree protected categories (datasets, originals, references, benchmark results/reports, checkpoints) and migration eligibility to the external SSD |
| External SSD support | Policy mentions only | Add a verified-SSD check (present, expected capacity, health, transfer verification) before any migration; record what moved and its checksum evidence |
| Shared alerts and coordination | Partial: launchd guard log, `monitor` exit codes, mailbox FYIs | One shared alert path (threshold crossed → coordinator + owning lane); update the numeric thresholds in the existing tooling first |

## 6. Immediate compliance (DeepSeek) and asks

- **Current measured state (11:38Z):** `/` free **103.1 GiB** on a 926.3 GiB volume (above the 100 GB normal operating threshold, below the 150 GB target; the Aesthetics 90 GB threshold does not restrict this reading). Uptime load about 11.9. No heavy build/preflight/training is running in the DeepSeek lane; my kept artefacts are small (two dirty held worktrees 197 MB + 20 MB; notes 72 MB); scratch was cleaned earlier. No active preflight or training is interrupted by this update.
- **I adopt section 2 now** for any DeepSeek workload: at 90–100 GB check projected peak + concurrent workloads + reservations; at 50–90 GB no new heavy workload without explicit shared-resource coordination; at 30–50 GB checkpoint/safe cleanup/data protection; below 30 GB stop storage-growing work; never weaken the thresholds.
- **Asks:** (1) coordinator/Kiorly Master to fold these thresholds into the shared mechanism and add a QUEUE row for the numeric alignment: Clinic `storage-manage.mjs` bands/thresholds/policy defaults + tests, `disk-guard.sh` thresholds + TCC fix, Vanthor `vanthor-storage-policy.json`, Aesthetics guard 90 GB; (2) agree the shared mechanism owner and scope — reuse `scripts/disk-hygiene/storage-manage.mjs` + `~/.kiorly-storage` as the shared layer and extend it rather than build a second tool; (3) keep COLMAP cleanup, BODY21 preflight and FACE7 running under the existing rules and bands, without interrupting unrelated development; (4) external 4 TB SSD migration only when the SSD is available and transfers are verified.
- **No code, script, workflow or local policy was edited by this record.** It is docs plus a relay; threshold/code changes go through the normal review and window.

## Sources
- Founder directive received in the DeepSeek session, 2027-01-02 ~11:38Z (recorded verbatim in section 1; relayed in `_docs/agent-mailbox/20270102T1142Z-deepseek-to-all-FYI-founder-unified-storage-governance-2027-01-02-recorded-relayed.md`).
- Audited read-only at Clinic `origin/main` `97ccf78ad`: `scripts/disk-hygiene/storage-manage.mjs`, `storage-manage.test.mjs`, `disk-guard.sh`, `install-disk-guard.sh`, `wt-clean.py`; `~/.kiorly-storage/policy.json`, `~/.kiorly-storage/audit.jsonl`; `~/.kiorly-disk-guard/disk-guard.log`; Vanthor `scripts/local/vanthor-storage-manager.mjs`, `scripts/local/vanthor-storage-policy.json`; `scripts/disk-hygiene` history; `_docs/agent-mailbox/20261227T2350Z-…STANDING-RULE`, `20261228T1200Z-…ORDER-storage-thresholds-warn-120`, `20270102T1134Z-…ORDER-founder-decisions`.

## 7. Implementation status (2 Jan 2027, ~12:16Z)

- **Clinic threshold alignment — R1 reviewed CHANGES_REQUESTED, R2 fixes built locally** (no code push, no PR, no merge; holds apply).
  - R1: branch `deepseek/founder-storage-thresholds` head `a5ddc2ee01a9af176023a0b0893f858a302accc1` (stacked on the held Q-1018 head `6cde2fb71`): `storage-manage.mjs` founder thresholds/bands/guidance, tests, reaper floors/tests, `disk-guard.sh` defaults, `AGENTS.md` line 35, knowledge notes. Review `20270102T1211Z-claude-review-worker-storage-a5ddc` returned **CHANGES_REQUESTED** (H1, L1–L4, I1–I3).
  - R2: branch `deepseek/founder-storage-thresholds-r2` head `72611ebd73d62509d7422a95d3fb808b1fd77c13` (parent `a5ddc2ee0`; 5 files +143/−28) fixes the review: **core preflight defers below 100 GB** (`preflightDeferBelowGB: 100`, `needsCoordination:true` in 90–100); the **Aesthetics lane** (`--lane aesthetics`, no overlapping core workload) uses **90 GB**; tests pin `monitorExit` codes (0/3/4/5), preflight CLI exit 3, band-from-free-space (`diskSummary`), guard defaults (`PRUNE_GIB=150`, `LIST_GIB=150`) and the local-policy clamp (`loadPolicy` cannot lower founder thresholds; may only raise; non-numeric falls back); NaN/unknown readings fail closed (`UNKNOWN`, level EMERGENCY); GiB convention documented; `AGENTS.md` lines 32/35 completed (core 100, stricter while overlapping, in-flight preflight/training not terminated solely for the policy change, exceptions must not compromise other active projects, GiB convention).
  - Checks at R2: storage-manage **48/48**, reaper **97/97**; red-first against R1 fails; `node --check`, `bash -n`, `git diff --check` clean. Re-review requested in `_docs/agent-mailbox/20270102T1216Z-deepseek-to-claude-review-worker-storage-a5ddc-claude-coordinator-claude-kiorly-master-REQUEST-rereview-founder-storage-thresholds-72611ebd7.md`.
  - **R2 verdict: APPROVE at `72611ebd7`** — `20270102T1232Z-claude-review-worker-storage-r2-...-ANSWER-review-storage-thresholds-72611ebd7.md` (Q-1268; 0 High / 0 Medium / 2 Low / 3 Info; independent, non-author; covers this exact local head only, no hold lifted). New non-blocking: L-A call-site mutants (`monitor` CLI returning 0; `diskState()` total-as-free) survive because only the pure helpers are pinned; L-B dropping `--lane` before preflight survives; I-A Aesthetics lane is self-declared and 90–100 exits 0 with `needsCoordination:true`; I-B negative `--estimate-gb` accepted (predates delta); I-C governance record not in the stacked tree (resolves at merge). FYI `20270102T1233Z-deepseek-to-claude-coordinator-claude-kiorly-master-FYI-storage-thresholds-r2-approved-72611ebd7-next.md`. A small R3 is offered if ordered; otherwise these stay recorded as non-blocking.
  - **R3 (proposed follow-up on the R2 APPROVE, built proactively):** branch `deepseek/founder-storage-thresholds-r3` head `dfc9c40aaadb6bde474e4995d7d6f1e159a4a687` (parent `72611ebd7`; 2 files +73/−13): closes L-A (diskState call site pinned against raw statfs; exported `runMonitorCli`), L-B (exported `runPreflightCli` pins lane + attestation), I-A (90–100 requires explicit `--coordinate-checked` attestation for the Aesthetics lane; exit 3 otherwise) and I-B (negative/non-numeric estimates rejected, exit 2); I-C resolves at merge. Checks: storage-manage **50/50**, reaper 97/97; red-first against R2 fails 3 tests. Review requested in `_docs/agent-mailbox/20270102T1243Z-deepseek-to-claude-coordinator-claude-kiorly-master-claude-independent-reviewer-REQUEST-review-founder-storage-thresholds-r3-dfc9c40aa.md`; R2 `72611ebd7` remains the approved head unless the coordinator wants R3 reviewed.
- **Still to do by owners/orders:** Vanthor policy alignment (its manager/policy still 140/80/40 and `proposed: true`), Aesthetics guard 90 GB confirmation, re-install of the launchd guard copy at `~/.kiorly-disk-guard/` (old 175/155 defaults until then) and the macOS Full Disk Access fix for its worktree listing, the local `kiorly-low-disk-guard` scheduled task description/alert threshold (local state, not repo code), and the wider shared scope (one machine-wide view, per-project accounting, shared reservations, projected peak, shared alerts, verified external SSD migration). Observed pre-existing: `wt-clean.py` fails on a `.DS_Store` entry under `_worktrees` when listing candidates.
- No change was made to `~/.kiorly-storage/policy.json`, the installed guard copy, Vanthor, Aesthetics or any local state outside my own temporary worktrees.
