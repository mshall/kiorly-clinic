# AH-C2 R7: TEST host headroom re-measure before the dormant `platform-marketplace` container (Q-012, 28 Dec 2026)

Status: **DRAFT, docs only, read-only measurement.** Nothing was started, stopped, pruned, applied or changed on any host, AWS account or environment. No secret, account id, host id, address or real data (the workflow masks them). TEST only; LIVE untouched.
Labels: **MEASURED** (observed today through the documented read-only path), **MEASURED-EARLIER** (observed by another lane, date given, not repeated today), **CODE-READ**, **ESTIMATE**, **UNVERIFIED**, **NOT MEASURED** (with the reason). No AH-C2 criterion is marked MET by this note.

## 1. Result in one table

| Question | Answer | Label |
|---|---|---|
| Root disk free now | **11.02 GiB** of 47.39 GiB (77% used); docker root is the same volume | MEASURED 27 Dec 2026 23:59Z |
| Does the dormant container need disk growth? | **No.** Same image as `platform-api`, so 0 new image bytes; writable layer plus logs are tens of MB. Free stays above the 8 GiB preflight floor (margin about 3.0 GiB) | MEASURED (free) + CODE-READ (same image) |
| Host memory (`MemAvailable`) now | **NOT MEASURED today** (see section 5) | NOT MEASURED |
| Host memory, latest earlier readings | 3,824 MB total, no swap, **564 to 615 MB available** (26 Dec, W647 and W656) | MEASURED-EARLIER |
| Does the dormant container fit? | **Disk: yes. Memory: NO, not without a host change** (section 6) | ESTIMATE from MEASURED-EARLIER |
| The "+20 GB volume growth" | **Already moot: the root volume was grown 30 to 50 GiB on 26 Dec (W587, workspace PR 632) and today reads 47.39 GiB usable.** Nothing to apply for disk | MEASURED + earlier record |

Premise correction: the queue row and brief mention about 9 GiB free and a +20 GB growth "not applied". The 9 GiB reading is real but dated (W647, 26 Dec, when the root was already 50 GiB: free space fell from 26.09 GiB at W587 to 9 GiB after releases), and the growth was applied on 26 Dec. The binding constraint for the new container is **memory**, not disk.

## 2. How it was measured (command lines, exact timestamps)

Path: the existing manual read-only workflow `kx-test host status` of the Marketplace repo (documented in its header and in `_docs/agent-mailbox/20261227T1557Z-claude-analysis-to-claude-coordinator-FYI-test-readonly-query-path-for-q1.md` section 1 as the CI precedent). It runs one fixed, allowlist-checked, read-only probe (`docker ps`, `docker image ls`, `df`, `docker system df`, release env tags) through the existing OIDC deploy role; it takes no deploy lock and writes nothing. No AWS credentials of mine were used.

| Step | Command line | UTC |
|---|---|---|
| Dispatch | `gh workflow run "kx-test host status" -R mshall/kiorly-marketplace --ref main -f min_free_gib=8` | 2026-12-27T23:58:39Z |
| Run | run id `52191530974`, head `5f749a1c`, conclusion success (about 1 minute) | 23:58:41Z to 23:59:38Z |
| Read | `gh run view 52191530974 -R mshall/kiorly-marketplace --log` (section "Read the host status") | 2026-12-27T23:59:38Z |
| Report time | host report written at 23:59:32Z | 2026-12-27T23:59:32Z |

Also read (CODE-READ, no AWS): workspace PR 640 merge (`01cca15d`, compose profile `marketplace-split`) diff of `infra/tofu/deploy/compose/docker-compose.yml`; the runbooks and notes cited in section 7.

## 3. Disk (MEASURED 27 Dec 2026 23:59Z)

| Item | Value |
|---|---|
| Root volume (also docker root) | 47.39 GiB usable, 36.36 GiB used, **11.02 GiB free**, 77% used |
| Data volume `/srv/kx` | NOT MEASURED today (the probe reads only root and docker root; earlier reading 19.52 GiB, 4% used on 26 Dec, MEASURED-EARLIER) |
| Docker images | 34.74 GB total, **21.88 GB (62%) reported reclaimable** (unused by a running container; part of it is protected rollback and release images, so the safe-clean yield is lower: UNVERIFIED) |
| Containers | 94.93 MB (all of them together) |
| Local volumes, build cache | 175.6 MB, 0 B |
| Deploy lock | none |
| Context | the host had just finished a release at about 23:52Z (`platform-api` and `platform-jobs` at `5f749a1c`, up 4 minutes), so this is a post-release trough: a transient of 7 to 17 GiB per release was seen before (W557, W647) |

Disk margin for the container: free 11.02 GiB minus the 8 GiB preflight floor = **3.02 GiB**. Against the 12 GiB per-window gate of the closure plan (`AH_C2_CLOSURE_PLAN_2026-12-27.md` section 3) the host is **0.98 GiB short right now**, which is the normal pattern after a release and is cleared by the documented `kiorly-test-host-triage-safe-clean` (dry first) by its role holder, not by me.

## 4. Containers and image size

Running containers (MEASURED, 10 services, all healthy): `platform-jobs` and `platform-api` (tag `5f749a1c`), `platform-provider` (`07a386ba-provider-svc`), `lab-api`, `passport`, `radiology-web`, `radiology-api`, `dental-web`, `dental-api`, `pharmacy-api`. Finding printed by the probe: `platform-sites` is in the applied release env but has no container (profile off, held or down).

Expected size of the Marketplace container image:

- CODE-READ: `platform-marketplace` is declared as `image: ${KX_REGISTRY}/platform:${PLATFORM_TAG}`, **the same image reference as `platform-api` and `platform-jobs`**, behind the off-by-default profile `marketplace-split`, `mem_limit: 640m`, port 4010, `JOBS_ENABLED=false`, `PRISMA_MIGRATE_ON_BOOT=false`. Starting it pulls nothing new and adds **0 image bytes** on disk.
- Per-image size of `platform:5f749a1c`: **NOT MEASURED**. The workflow report does not print the `@@images` table, and I did not use any other AWS path (no ECR describe call; no session of a host role was available). The earlier W563 figure (13 images, 15.65 GB for the running set) is the closest reading (MEASURED-EARLIER, 26 Dec).

## 5. Memory (NOT MEASURED today) and why

`MemAvailable` is not in the allowlist of the read-only status probe, and the documented memory readers (`kiorly-test-provider-split-read view=host`, T-11) need an assumed host-role session, which a human starts through the SSO profile (`infra/tofu/live/staging/frankfurt/agent-roles/README.md`, `_docs/agent-access/ACCESS_MODEL.md`). This session holds no such role: the only AWS identity on the workstation is a personal IAM user, which is not the documented path, so I did not use it and did not improvise. **Reason: no authorised read path for host memory in this session.** Needed to close it: the coordinator (or a role holder) runs `view=host` once and records `MemAvailable`, `platform-api` and `platform-jobs` cgroup `memory.current`, and the OOM-kill counter.

Latest earlier readings (MEASURED-EARLIER, not repeated here):

| Date | Reading | Source |
|---|---|---|
| 26 Dec (W647) | 3,824 MB host, no swap, 568 then 564 MB available (driver floor 600 MB, preflight refused) | `_docs/agent-knowledge/w647.md` |
| 26 Dec (W656) | 615 MB available after cleaning (margin 15 MB over the floor) | `_docs/agent-knowledge/w656.md`, `w668.md` |
| 23 Dec (W41) | 3.8 GB RAM, about 1.6 GB available then; clamd OOM-killed inside the 512 MiB `platform-jobs` cgroup | `_docs/agent-mailbox/20261223T1245Z-w41-to-claude-ROW-F-509-NOT-MERGED-real-cause-OOM-clamd-platform-jobs.md` |

Since 26 Dec the same set of containers runs, plus a Provider image roll; the running set today (section 4) matches, so the 564 to 615 MB range is a reasonable expectation but remains **UNVERIFIED for today**.

## 6. Fit conclusion

**Disk: fits without growth.** 0 new image bytes, tens of MB of writable layer and logs, free 11.02 GiB (3.02 GiB above the 8 GiB floor). The `+20 GB` request is not needed for this container, and the 50 GiB root volume already exists.

**Memory: does not fit as the host stands (ESTIMATE from MEASURED-EARLIER; re-measure to confirm).**

| Term | MB or MiB | Label |
|---|---|---|
| Host RAM, no swap | 3,824 MB | MEASURED-EARLIER |
| Available, latest readings | 564 to 615 MB | MEASURED-EARLIER |
| Container cap (`mem_limit`) | 640 MiB (about 671 MB) | CODE-READ |
| Healthy comparable Nest container in use | `platform-jobs` 253 MiB of 512 MiB (23 Dec) | MEASURED-EARLIER |
| Expected resident size of the dormant container | about 250 to 500 MiB (a booted Nest process; Kimi's local DI-compile samples after compile were 492 to 750 MiB with ts-node, an upper bound, not host data) | ESTIMATE |
| Available after start | **about 65 to 365 MB, down to 0 or negative if it grows toward the 640 MiB cap** | ESTIMATE |

Margin: negative against every documented gate: the V4/P5 driver floor 600 MB (`providersplit-p5-run.sh`), the O2 co-location gates 512 MiB (post-switch) and 1024 MiB (pre-switch, `AH_C2_O2_FLAG_CONTROL_PLANE_PROPOSAL_2026-12-27.md` section 6). Even the best reading (615 MB) minus the low end of the estimate (250 MiB) leaves about 350 MB.

Failure mode if it starts anyway (no swap): the container itself is capped at 640 MiB, but the host has no memory headroom to give, so the kernel out-of-memory killer picks a victim. Likely victims are the largest cgroup members, which today include the clamd child in `platform-jobs` (already OOM-killed on 23 Dec) and the Provider or `platform-api`; `restart: unless-stopped` then produces a crash-restart loop, and `docker compose up --wait` exits 1 on a release that happens during it. A starting container could also make the next window preflight refuse (`host_memory`), blocking the V4 driver and the closure windows. Disk is not the failure here; memory is.

## 7. What would make it fit (NOT applied, none is mine to apply)

| Option | Effect | Cost / owner |
|---|---|---|
| A. Measure first, then decide | `view=host` read by a role holder; if `MemAvailable` is above about 1.1 GiB the container fits | free; coordinator window |
| B. 2 GiB swap file (W668 option B: exact commands and rollback are in `_docs/agent-knowledge/w668.md`) | protects the host from OOM kills; `MemAvailable` does not count swap, so preflights may still refuse | no cost, about 2 GiB of the 50 GiB root; host change, coordinator |
| C. Stop an idle container for the window | frees its working set | per-window coordinator decision |
| D. Larger host (`t4g.large`, about +30 USD per month ESTIMATE, W668) | removes the constraint | new recurring cost: founder only (class E) |
| E. Not needed | disk growth: already done on 26 Dec | none |

Recommendation: do A first in the next granted TEST window and decide B or C from the number; do not start `marketplace-split` until `MemAvailable` before start is at least 1,024 MiB (the O2 gate) or the swap and floor decision is recorded. Nothing here changes the DR-2 ruling (dormant container, `JOBS_ENABLED=false`).

## 8. What is still UNVERIFIED

- Host `MemAvailable`, per-container memory and OOM counters today (needs a role session; section 5).
- Per-image size of `platform:5f749a1c` and the real reclaimable amount of `safe-clean` (probe prints only the totals in the report).
- Data volume `/srv/kx` free space today.
- Whether the numbers hold after the next release (free disk swings by 7 to 17 GiB around releases).

Four statuses: implementation not applicable (measurement note); TEST read only, no change; LIVE not touched; activation not active. `[creative-tools]` considered, skipped: documentation note, no design work.
