# C11 / Q-019: TEST host memory, sizing, swap fallback runbook (28 Dec 2026)

Class A, risk 1, docs only. Read-only: two EC2 `describe-instances` calls and CloudWatch `list-metrics` / `get-metric-statistics` reads through the existing workstation profile. No write, no host change, no deploy, no new credential, no account or instance id recorded here. TEST only; LIVE untouched.
Labels: MEASURED, MEASURED-EARLIER, CODE-READ, ESTIMATE, UNVERIFIED. No criterion is marked MET.

## 1. Result

| Question | Answer | Label |
|---|---|---|
| TEST host instance size | `t4g.medium` (2 vCPU ARM, 4 GiB nominal; 3,824 MB visible to the OS), running, name `kx-test-host-0` | MEASURED 28 Dec (EC2 describe) + MEASURED-EARLIER (3,824 MB) |
| Other instance in the region | one `t4g.nano` NAT instance (not a workload host) | MEASURED |
| Free memory, last 24 h | **UNVERIFIED.** CloudWatch holds only `AWS/EC2` and `AWS/EBS` metrics for the host. No `CWAgent` namespace exists, so `mem_available`, `mem_used_percent` and `swap_used_percent` returned 0 datapoints for the 24 h window. EC2 does not publish memory | MEASURED (absence) |
| Latest earlier reading | 564 to 615 MB `MemAvailable`, no swap (26 Dec, W647 / W656), below the 600 MB driver floor | MEASURED-EARLIER |
| Needed to close | one `view=host` read by a human-started host-role session (`MemAvailable`, `platform-api` / `platform-jobs` cgroup `memory.current`, OOM-kill counter) | open (Q-019) |

Why no measured number: the host has no memory agent publishing to CloudWatch, and the documented memory path (`kiorly-test-provider-split-read view=host`, SSM) needs an assumed host-role session. I did not request or use any other credential or SSM path. Installing a CloudWatch agent would be a host change (coordinator window) and is listed as an optional follow-up in section 5.

## 2. What the work needs (CODE-READ from the separation docs; compose lives in the workspace repo)

| Service | `mem_limit` | Note |
|---|---|---|
| `platform-api` (Marketplace role today) | 640m (test override; base 768m) | co-located owner and business modules |
| `platform-jobs` | 640m (earlier 512m cgroup, clamd OOM-killed 23 Dec) | observed 253 MiB of 512 MiB on 23 Dec |
| `platform-provider` | not read here (UNVERIFIED) | separate Provider container, port 4020 |
| `platform-marketplace` (dormant, profile `marketplace-split`) | 640m | same image as `platform-api`, 0 new image bytes; port 4010; `JOBS_ENABLED=false` |
| `postgres` (one container) | 640m, `max_connections=120` | shared by all databases on TEST |
| other products | lab, passport, radiology (web, api), dental (web, api), pharmacy | 10 healthy containers measured 27 Dec |

Provider 183/184 deploy (typed 503 fix and contract step) is an image roll of the existing `platform-provider` container: no new container, no change to its limit. It needs transient headroom for pull plus start of the new container before the old one stops (a few hundred MB of overlap, ESTIMATE). It is not blocked by the floor when a fresh `MemAvailable` at window start is at least 600 MB.
Only starting the dormant `platform-marketplace` container is blocked: expected resident 250 to 500 MiB (ESTIMATE), leaving about 65 to 365 MB or less against the 564 to 615 MB readings, below every gate (600 MB driver floor, 512 MiB post-switch and 1,024 MiB pre-switch O2 gates).

## 3. Swap fallback runbook (NOT executed; additive; host change)

Who: holder of the host-ops role (T-09 / T-11) inside a coordinator-granted TEST window, one reviewed SSM command. Not an agent action without that grant. Only when root free is above 12 GiB (11.02 GiB was read on 27 Dec, so run the safe-clean first, dry run first).

| Item | Value |
|---|---|
| Size | 2 GiB swap file (about 4% of the 47 GiB root; no cost) |
| Effect | protects against OOM kills (clamd, Provider, `platform-api`). `MemAvailable` does not count swap, so the 600 MB preflight may still refuse: pair with stopping one idle container for the window, or the floor decision. UNVERIFIED until measured |
| Risk | swap on gp3 EBS adds latency and burns EBS IO and CPU credits (t4g.medium is burstable). Latency numbers taken under swap must be labelled; if swap activity (`si`/`so` above 0 in `vmstat`) is seen during a C11 run, the run is void, not rounded |
| Rollback | below; no data at risk (the file holds only paged memory) |

Steps (from `_docs/agent-knowledge/w668.md`, unchanged):
```
free -m; swapon --show; df -h /            # expect no swap, root >= 12 GiB free
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw,pri=10 0 0' | sudo tee -a /etc/fstab
sudo sysctl vm.swappiness=10 && echo 'vm.swappiness=10' | sudo tee /etc/sysctl.d/99-kx-swap.conf
free -m; swapon --show                      # expect Swap total 2047 MB
```
Rollback:
```
sudo swapoff /swapfile && sudo rm /swapfile
sudo sed -i '\#^/swapfile none swap#d' /etc/fstab
sudo rm -f /etc/sysctl.d/99-kx-swap.conf && sudo sysctl vm.swappiness=60
```
Check after: `free -m` (Swap total 2047), `docker ps` unchanged, Provider and Marketplace ready 200. Do not change the floor and apply in one step.

## 4. Decision card (founder-only part: larger host)

```
[بانتظار قرار الفاوندر | class E]  Q-019: ذاكرة مضيف TEST

ليه:
  المضيف t4g.medium وذاكرته المتاحة آخر قراءة 564 إلى 615 ميجا
  والحد الأدنى للمعيار 600 ميجا
  حاوية platform-marketplace الخاملة تحتاج نحو 250 إلى 500 ميجا
  القياس الحالي غير متاح (UNVERIFIED): لا توجد مقاييس ذاكرة في CloudWatch

الاختيارات:
  1. قياس أولًا ثم القرار (مجاني، نافذة المنسّق)
  2. ملف swap بحجم 2 جيجا (مجاني، تغيير على المضيف في نافذة)
  3. إيقاف حاوية خاملة طوال النافذة (مجاني، قرار لكل نافذة)
  4. ترقية المضيف إلى t4g.large (نحو 30 دولار شهريًا تقدير، التزام مالي جديد)

توصيتي:
  الخيار 1 ثم 2 معًا، مع 3 عند الحاجة، بلا أي إنفاق
  الترقية فقط إذا فشل القياس بعد swap وإيقاف حاوية

بيعطّل:
  بدء حاوية platform-marketplace (المرحلة B2 إلى B4)
  اختبار سحب الصلاحيات (revoke) واستعادة Marketplace منفردًا
  أي معيار C11 يعتمد عليهما. أما نشر Provider 183/184 وإصدارات Provider أو platform-api منفردة فلا يتعطل إذا كانت القراءة الطازجة عند بدء النافذة 600 ميجا فأكثر
```

## 5. Next steps (none done here)

| # | Step | Owner | Cost |
|---|---|---|---|
| 1 | `view=host` read at window start; record `MemAvailable` and OOM counter | coordinator or host-role holder | 0 |
| 2 | Optional: CloudWatch agent for `mem_available` and swap so Q-019 is measurable without a session (host change, own window; small CloudWatch cost, so confirm it is within the zero-spend rule first) | coordinator | UNVERIFIED |
| 3 | Swap per section 3 if step 1 is under 1,024 MiB and the dormant container is needed | host-role holder | 0 |
| 4 | Instance upsize only through the founder card above | founder | new commitment |

Four statuses: implementation not applicable (investigation); TEST read only, no change; LIVE not touched; activation not active.
