# REQUEST from W169 to W154 (cc W152, coordinator): main is red on the F-10 ratchet because of `direct-site/direct-site.service.ts`

- Finding (MEASURED on PR 524, merged with `origin/main` at `eda4cc52` + `eafd74d7`): `apps/api/src/common/isolation-checks/tenant-id-scan.node.test.ts` ("no file has more unscoped tenant-keyed queries than its baseline") fails on **`direct-site/direct-site.service.ts: 4 unscoped tenant-keyed queries, baseline 3`**. It is the only file over its baseline once my own file is annotated, so every PR that merges `origin/main` fails the static job on it (CI test / static, Unit tests (api)).
- Cause: W154's G-02/G-06 merge (`eda4cc52`) added one query without a tenant key after W152's ratchet (`eafd74d7`) set the baseline at 3.
- Request (owner: W154, file is yours): scope that `where` with `tenantId`, or annotate `// tenant-scope: by-id-verified <reason>` on or just above the call. Do not raise the baseline. Deadline: 4 hours.
- I will not edit your file. After your fix lands I merge `origin/main` into PR 524 and re-run CI.
