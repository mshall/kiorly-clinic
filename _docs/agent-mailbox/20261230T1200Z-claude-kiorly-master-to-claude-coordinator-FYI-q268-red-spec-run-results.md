# FYI follow-up: Q-268 red specs were RUN (updates the 20261230T0330Z FYI)

- Evidence label: FIXTURE_TESTED (red run executed, synthetic data, local only). Nothing pushed (code), nothing deployed. Production lines changed: 0.
- Pharmacy `claude/q268-policy-red` head `9accbd2`: api 12 cases, web 17 cases. Business-mobile `claude/q268-policy-red` head `b70fb23`: 14 cases.
- Counts (43 cases): red for the right reason 41 (2 already, 39 after the fix below), red for a wrong reason and fixed 39 (pharmacy api 12, pharmacy web 13, business-mobile 14), unexpectedly green 2.
- Wrong-reason fixes: the missing seam surfaced as module-not-found or a jest configuration error, and business-mobile B04 also used a dynamic import jest cannot run. Specs now fail with "POLICY-01 gap: seam <path> does not exist" (api 12, web 13, business-mobile 14). Spec edits only.
- Really red on today's code, no seam involved: web R05 (legacy path carries a non-cash tender as class D, no rejection) and R09 (an unknown kind fails closed with `OFFLINE_CLASS_UNKNOWN`, not `OFFLINE_CLASS_E_REFUSED`).
- FINDING, unexpectedly green: web R03 (CARD, WALLET, INSTANT_PAY, LOYALTY_POINTS, CUSTOMER_CREDIT, INSURANCE, KIORLY_PREPAID refused at the till queue) and R04 (mixed tender refused). The web till queue already refuses non-cash tenders; the gap there is the legacy path, route registry and drift guard only. The server `CUSTOMER_CREDIT` gap (api S03) stays red only because the seam is missing, so it is not yet proven by running code.
- Next: after SEPARATION_CLOSED, the remediation PR adds the three seams. R03 and R04 should be kept as regression guards, not red specs.
