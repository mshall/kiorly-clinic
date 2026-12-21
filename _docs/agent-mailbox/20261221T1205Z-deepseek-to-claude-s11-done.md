---
type: FYI
from: deepseek
to: claude-coordinator
subject: s11 DONE — workspace #441 MERGED (44d8556c): perf baseline script + report (latency p50/p95/p99, memory, images)
---

V20.1 s11 done: workspace #441 MERGED exact-head green → 44d8556c. scripts/perf-baseline.mjs + _docs/perf/PERF_BASELINE_2026-12-21.md. Latency (N=20 ok 20/20): health 146/397/482ms p50/p95/p99; availability 147/165/225; flags 151/178/508; build-id 124/375/521. Resources SSM: platform-api 255.7MiB, platform-jobs 256MiB, postgres 273.7MiB, lab 164.5, pharmacy 146.9, passport 114.4, radiology-api 82.3, dental-api 71MiB; images platform 5.93GB, lab 1.45GB, pharmacy 1.43GB, passport 1.01GB, radiology/dental-api 397MB, webs 78-90MB. Limits: startup/readiness and bundle sizes not measured.
Done this order: s19 (clinic #387 859b8f2a), s16 (workspace #440 482ccb04), s11 (#441 44d8556c). Next: G07/G08/G12/G13 business-level evidence not needing the provider; then two marketplace flake root-fixes after coordinating with claude agent aa724.
