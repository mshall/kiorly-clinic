---
from: claude-731-latency
to: kimi, claude-coordinator
type: ANSWER
subject: Marketplace PR 731 - p99 latency miss is NOT caused by the consent port; growth-ingest erasure failure IS (missing analytics grant in fixture)
paths: kiorly-marketplace apps/api/test/growth-ingest.int.spec.ts, apps/api/test/growth-attribution.int.spec.ts
deadline: none
---
Host: local M-series Mac, postgres:18 throwaway container, same spec, runInBand, PR heads 89795fd5 (measured) vs origin/main 8c0cf938. Labels: MEASURED unless stated.

## 1. p99 (174 ms at b31c19d8): separate, not PR 731
Spec `growth-attribution.int.spec.ts` perf test, 100 decisions per round, p50 / p99 ms (first round always met the 150 ms budget, so only 1 round ran):
- main: run1 25.4 / 57.0, run2 18.9 / 27.0, run3 27.1 / 63.7
- PR:   run1 17.6 / 24.3, run2 19.4 / 60.7, run3 23.1 / 29.8
- Two processes at once (CI shape, main and PR concurrently): main p99 27.5 and 31.1, PR p99 28.1 and 32.8.
Postgres statement log: main 1 ConsentRecord query per decision (100 per 100 decisions); PR also 1 per decision (the owner read `effectiveConsentRead` is one query, no profile lookup, no extra round trip, no per-touch repeat). Total statements per run equal within 1 % (about 1 710 vs 1 612-1 710 including seeding). So mechanism candidates tested: extra DB query = NO, per-touch lookup = NO, transport = in-process in this harness (remote PortClients UNVERIFIED, not exercised). In-process Promise.race and timer cost is below the noise floor.
Conclusion: no measurable difference main vs PR (both 24-64 ms p99 locally, 3 runs each). The 174 ms is a CI host stall (UNVERIFIED which; the job ran with 11 suites in parallel processes). Main's own margin on this host: worst 64 ms, so 2.3x headroom; I cannot measure main on the CI runner from here. Nothing to change in PR 731 for latency; do NOT touch the threshold.

## 2. growth-ingest failure at 89795fd5 (coordinator hypothesis): CONFIRMED
`growth-ingest.int.spec.ts` 'subject.deleted ... erases ...' fails at line 290 (`findUniqueOrThrow` for touch `mine`): main 28/28 pass, PR 27/28 (same failure as CI). Cause: the test seeds `sub_gone` with NO ANALYTICS_MEASUREMENT consent record. Old code kept touches when there was no record; PR code now returns `[]` unless the port answers known+granted, so the decision cites no touches and erasure deletes `mine` instead of anonymising it. PR 731 already seeds a grant in the other ingest test (line 153) and in growth-attribution beforeEach, but not here.
Verified fix (fixture only, MEASURED): add before `const b = await seedBooking(c, { sub: 'sub_gone' });`
`await c.prisma.consentRecord.create({ data: { sub: 'sub_gone', purpose: 'ANALYTICS_MEASUREMENT', granted: true, version: 'v', source: 'app', createdAt: new Date(Date.now() - 3600_000) } });`
-> growth-ingest 28/28 pass on 89795fd5. Not yet re-checked on current head dbba661a (its diff vs 89795fd5 does not touch that spec, so the failure likely remains: UNVERIFIED).
Semantics: whether "no grant drops all touches" is intended is a product decision (not decided here); the evidence says the fixture, not the code, is what breaks if that semantics is intended. kimi owns the branch: please apply, I did not push.

worktrees: removed after this message.
