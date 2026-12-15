# 08A Egypt pricing — market scan & undercut matrix

**Scanned at (UTC):** 2026-12-15T04:33:26Z
**Cohort key (TEST new business only):** `TEST_EG_UNDERCUT_20`
**Rule:** floor(reference_minor * 80 / 100); free/trial excluded; TEST cohort TEST_EG_UNDERCUT_20 for new business only
**Publish:** NOT_PUBLISHED — requires Kiorly Ops propose/approve; grandfathered Subscription.planPriceId untouched

## Sector undercut floors

| Sector | Lowest vendor | Tier | Ref EGP | Target (−20%) | Prior Kiorly list | Note |
|--------|---------------|------|--------:|--------------:|------------------:|------|
| clinic | Zahw | single plan (1 doctor + 3 staff) | 200.00 | **160.00** | 699.00 | TEST cohort TEST_EG_UNDERCUT_20 for new business only; grandfathered planPriceId frozen |
| dental | ZAD (seed) | starter | 200.00 | **160.00** | 699.00 | TEST cohort TEST_EG_UNDERCUT_20 for new business only; grandfathered planPriceId frozen |
| pharmacy | Dose | single branch (launch promo 50%) | 250.00 | **200.00** | 599.00 | TEST cohort TEST_EG_UNDERCUT_20 for new business only; grandfathered planPriceId frozen |
| lab | Dopa | laboratory starting | 249.00 | **199.20** | 499.00 | TEST cohort TEST_EG_UNDERCUT_20 for new business only; grandfathered planPriceId frozen |
| radiology | MultiStore / Starsoft | radiology center from | 299.00 | **239.20** | 1499.00 | TEST cohort TEST_EG_UNDERCUT_20 for new business only; grandfathered planPriceId frozen |
| nursing | Dopa | homecare starting | 249.00 | **199.20** | 999.00 | TEST cohort TEST_EG_UNDERCUT_20 for new business only; grandfathered planPriceId frozen |

## Acquisition campaign scenarios (configurable; not stacked with undercut by default)

| Base monthly | −25% monthly | Annual on 12× base then −40% |
|-------------:|-------------:|-----------------------------:|
| 699.00 | 524.25 | 5,032.80 |

Enable campaign engine by default; activating a commitment requires a configured campaign.

## URL probes (this run)

```
url_status_bytes
200	19960	https://zahw.app/pricing
200	8973	https://kashfwroshetta.com/pricing
200	103146	https://doseshq.com/pricing
200	50234	https://dopa.care/clinic-laboratory
200	49363	https://dopa.care/clinic-homecare
200	30185	https://store.starsoftapp.com/systems/radiology-center
200	40029	https://zad-book.com/clinic/booking/
200	42960	https://zad-book.com/clinic/dental/
200	168628	https://tabbaba.com/pricing/
200	53285	https://pharmaflow.online/pricing
200	50361	https://www.pharmaedg.com/ar/pricing
```

## Refresh command

```bash
bash scripts/egypt-market-scan.sh
```
