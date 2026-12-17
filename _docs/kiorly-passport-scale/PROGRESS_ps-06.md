# PROGRESS ps-06: financial center and insurance readiness (sections 15, 16)

Owner session: ps-06. Repo: mshall/kiorly-marketplace, branch `passport/ps-06`, PR https://github.com/mshall/kiorly-marketplace/pull/331. Code: `apps/api/src/passport-finance/`, migration `20271217131706_passport_finance_coverage` (additive), routes `me/passport/finance*` and `me/passport/coverage*`. Updated 17 Dec 2026.

Design: a read model over the Kiorly Pay journal (PaymentIntent, Refund, PaymentDispute). No new money store, no money movement, no new registry flags (reuses KX_PAY_ORCHESTRATION and kiorly.patient_insurance). Plans state what is owed; instalments point at the payments that settled them.

Evidence: 31 unit tests with hand-calculated fixtures (plan 100000: paid 85000, refunded 10000, net 75000, pending 20000, outstanding 25000) and 9 integration tests on real Postgres 16 (migration deploy, family payer view, refund check, invoice PDF, coverage). Typecheck, module-boundary, naming gate, route classification and OpenAPI export clean locally. CI on the PR is the merge gate.

```
P15-R001 | MERGED | https://github.com/mshall/kiorly-marketplace/commit/6c97e55f97774a81c8e4dff29ba828940c923767 | plans (quote, deposit, instalments, invoice), seller, payor context, paid/outstanding/pending, receipts, refunds, disputes, family payer view without service
P15-R002 | MERGED | https://github.com/mshall/kiorly-marketplace/commit/6c97e55f97774a81c8e4dff29ba828940c923767 | exact instalment split, partial and split allocation, co-branded bilingual invoice PDF; binding a new payment link to an instalment and provider-side plan issuing are not built yet (existing me/payments confirm is reused)
P15-R003 | BLOCKED | https://github.com/mshall/kiorly-marketplace/pull/331 | no NearPay adapter or approved sandbox capability exists in the code; owner pay-infra/founder: provide the approved SDK + sandbox, then add an adapter behind the PSP-neutral contract
P15-R004 | MERGED | https://github.com/mshall/kiorly-marketplace/commit/6c97e55f97774a81c8e4dff29ba828940c923767 | delayed charge, pending, duplicate row, refund mismatch, family payer no clinical access, refund after discovery pause, exact reconciliation; invoice-failure path not exercised
P16-R001 | MERGED | https://github.com/mshall/kiorly-marketplace/commit/6c97e55f97774a81c8e4dff29ba828940c923767 | coverage per person with insurer, plan, network, dates, approvals, claim references; card media is a reserved opaque key, no capture (OCR vendor gate still founder-owned); contributions not modelled
P16-R002 | MERGED | https://github.com/mshall/kiorly-marketplace/commit/6c97e55f97774a81c8e4dff29ba828940c923767 | PATIENT_ENTERED / PROVIDER_RECORDED / VERIFIED with source and time, patient route cannot promote, reimbursementPromised is always false; provider and insurer writers not built yet
P16-R003 | MERGED | https://github.com/mshall/kiorly-marketplace/commit/6c97e55f97774a81c8e4dff29ba828940c923767 | filter is the network name only; not yet wired into the marketplace search request (ps-05 owns search)
P16-R004 | MERGED | https://github.com/mshall/kiorly-marketplace/commit/6c97e55f97774a81c8e4dff29ba828940c923767 | expired card, denied coverage, dependant-specific benefits, wrong person
```

Next: merge #331 on green CI, deploy via Deploy to kx-test, verify build id; then provider-side plan issuing and payment binding, and the provider/insurer coverage writers.

Status 17 Dec 2026: PR #331 merged as 6c97e55f with every CI check green (4 integration shards included). Not DEPLOYED_TEST yet: main CI restarts on each newer merge, so Deploy to kx-test is skipped until a run completes green on the latest main; next step is to verify the build id on admin.test.kiorly.com then hosted-check `me/passport/finance` (needs a synthetic account; flag KX_PAY_ORCHESTRATION is off on TEST).
