# V4 Evidence Index

**Asia/Dubai refresh:** 2026-12-15 ≈ 08:48  
**Master PR:** [clinic#227](https://github.com/mshall/kiorly-clinic/pull/227)  
**MH:** out of scope

## Rerun

```bash
bash scripts/j01/companion-journeys.sh
bash scripts/j01/e01-e20-matrix.sh
bash scripts/egypt-market-scan.sh
cd apps/api && node --import tsx --test \
  src/enterprise/financial-integrity*.node.test.ts \
  src/ops-depth/recovery-queue.node.test.ts
curl -fsS 'https://test.kiorly.com/api/v1/availability/decision?market=EG'
curl -fsS 'https://test.kiorly.com/api/v1/public/plans' | head -c 400
```

## Artifacts in this folder

| File | Claim |
|------|--------|
| `CLOSURE_REGISTER.md` / `.json` | Durable ID register |
| `HOSTED_PRELAUNCH_PROBE.json` | EG bookingOpen=false |
| `HOSTED_PLANS_PROBE.json` | Clinic 699/1599/2999; Pharmacy/Lab TBA |
| `E01_E20_SUMMARY.json` / `E01_E20_RUN.jsonl` | 12 L2 PASS / 8 SKIPPED |
| `E01_E20_MATRIX.md` | Mapping |
| `FLAG_EFFECTIVE_STATE.json` | 150 / 107 ON / 18 locked (code-defaults) |
| `CAPABILITY_MATRIX.md` | Per-sector labels |
| `EXEC_SUMMARY_AR.md` | Arabic founder board |
| `HOSTED_PRODUCT_PAGES.json` | Six product pages 200; titles Kiorly; CSP/leads still api.test.kiorex.com |

## Open PRs (merge when green; founder approve as required)

| PR | Topic |
|----|--------|
| clinic#227 | V4 finance + register + nav |
| clinic#226 | MH façade (leave / MH track) |
| account#88 | AR Home brand |
| account#89 | IdP Cognito proof |
| account#90 | Business plans → test.kiorly.com |
| marketplace#291/#292 | Brand + SEO canonical |
| pharmacy#31 · lab#24 · dental#34 · radiology#27 | Connect aliases |
| workspace#193 | Handoff tip |

## Decisions (honest)

Marketplace public · real payments · Egypt production → **NO-GO**  
Demos / Clinic pilot / provider acquisition → **CONDITIONAL**  
Pharmacy/Lab/Nursing pilot → **NO-GO** until TEST hosts DNS healthy + published prices
