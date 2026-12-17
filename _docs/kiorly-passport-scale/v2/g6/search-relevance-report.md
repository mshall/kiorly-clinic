# g6 search relevance report (section 20)

Evidence label: FIXTURE_TESTED. Fixture search-fixtures/2026-12-1, index 2b3961e98c8e7bdb, ranking rank/2026-12-1, lexicon search-lexicon/2026-12-1. 67 labeled queries, 23 synthetic projections (21 indexed, 2 excluded: p-dent-unpub UNPUBLISHED; p-peds-withdrawn CREDENTIAL_WITHDRAWN), 20 timed runs per query.

| Locale | Queries | Top-1 | P@3 | MRR | Empty rate | Unexpected empty | p50 ms | p95 ms | p99 ms |
|---|---|---|---|---|---|---|---|---|---|
| ar | 24 | 1 | 1 | 1 | 0.042 | 0 | 0.048 | 0.225 | 0.432 |
| en | 21 | 1 | 1 | 1 | 0.048 | 0 | 0.037 | 0.214 | 0.454 |
| fr | 10 | 1 | 1 | 1 | 0 | 0 | 0.036 | 0.085 | 0.229 |
| es | 12 | 1 | 1 | 1 | 0 | 0 | 0.034 | 0.098 | 0.207 |
| ALL | 67 | 1 | 1 | 1 | 0.03 | 0 | 0.041 | 0.198 | 0.397 |

Misses: none.

## How to read this (limits stated plainly)
- The queries, the lexicon and the synthetic corpus were written by the same author in the same session. Top-1 of 1.0 shows the engine implements the reviewed lexicon; it is NOT an independent measure of relevance on real users. Real relevance needs a labeled set written by someone who did not write the lexicon, run against the approved live index (POST admin/passport-scale/v2/search/evaluation with queries).
- Top-1 counts a query as a hit when the first result is in the labeled relevant set; broad concept queries (e.g. Dentist) have several acceptable answers.
- Latency is in-process on a 23-document index on a laptop. It is not a load test and says nothing about 100k documents; no scale claim is made.
- Arabic colloquial, French and Spanish wording and the sponsorship labels are REVIEW_PENDING for a qualified human reviewer.
- Required fixtures covered: "دكتور سنان" (ambiguous: dentists first, a person named Sinan second), "طبيب أسنان", "Dentist", "Dental clinic", plus typo, abbreviation, diacritic, CBC spelling and zero-result cases.

## Reproduce
cd apps/api && NODE_OPTIONS=--experimental-vm-modules npx jest --selectProjects unit --testPathPatterns passport-v2-g6

