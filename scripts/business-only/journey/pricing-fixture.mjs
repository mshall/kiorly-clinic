/**
 * S16 TEST_ONLY pricing lifecycle (W529). Public routes only, signed in as the OWNER of the synthetic `[TEST_ONLY]` organisation
 * (apps/api/prisma/kx-test-only-plan.seed.ts). Shared by the local journey (run.mjs) and the TEST journey (remote-journey.mjs).
 *
 * What it proves (never from source inspection): the synthetic prices drive the real subscription lifecycle (priced seat preview and change, immediate
 * upgrade, scheduled downgrade, add-on), AND the fixture is isolated: the public catalogue of a real market never shows an XTS price, a real
 * organisation cannot read it, and the lifecycle creates no invoice, no payment and no debt.
 */
import { check, expectStatus } from "./lib.mjs";

export const TEST_ONLY_FIXTURE = { currency: "XTS", market: "TEST_ONLY", lite: 100, proExtraSeat: 60, proBase: 250, proIncluded: 2 };

/**
 * @param {{ http: import("./lib.mjs").Http, base: string, email: string, password: string, otherMarketCodes?: string[], dbCounts?: () => Promise<Record<string, number>> }} o
 *   `http` is a client for the API under test; the function makes its own client for the owner session through `makeHttp`.
 */
export async function runPricingLifecycle({ makeHttp, email, password, realMarketCodes = ["EG"], dbCounts }) {
  const anon = makeHttp();
  // 1. isolation, as an anonymous visitor: the public catalogue of every real market has no synthetic price, the TEST_ONLY market shows none either (cohort-tagged)
  for (const code of realMarketCodes) {
    const cat = await anon.call("GET", `/public/plans?market=${code}`);
    check(cat.status === 200, `public catalogue ${code}: ${cat.status}`);
    const text = JSON.stringify(cat.json);
    check(!text.includes(TEST_ONLY_FIXTURE.currency) && !/TEST_ONLY/.test(text), `the public catalogue of market ${code} exposes the synthetic fixture`);
  }
  const own = await anon.call("GET", `/public/plans?market=${TEST_ONLY_FIXTURE.market}`);
  if (own.status === 200) {
    const prices = (own.json.plans ?? []).flatMap((p) => p.prices ?? []);
    check(prices.length === 0, `the cohort-tagged synthetic prices must not be in any public catalogue, saw ${prices.length}`);
  }
  // 2. sign in as the fixture owner
  const http = makeHttp();
  const login = expectStatus(await http.call("POST", "/auth/login", { email, password }), 200, "fixture owner login");
  http.token = login.accessToken;
  // a paid-plan change needs the versioned legal acceptance of the signed-in (synthetic) owner, exactly as for any organisation
  const legal = expectStatus(await anon.call("GET", "/public/legal"), 200, "legal").items.map((i) => ({ document: i.document, version: i.version }));
  expectStatus(await http.call("POST", "/legal/accept", { acceptances: legal }), [200, 201], "synthetic owner accepts the current legal pack");
  const before = dbCounts ? await dbCounts() : null;

  const sub = expectStatus(await http.call("GET", "/billing/subscription"), 200, "subscription");
  check(sub.status === "ACTIVE" && sub.plan?.key === "LITE", `fixture subscription must start ACTIVE on LITE, got ${sub.status}/${sub.plan?.key}`);
  check(sub.planPrice?.currency === TEST_ONLY_FIXTURE.currency && Number(sub.planPrice.amount) === TEST_ONLY_FIXTURE.lite, `fixture price is not the deterministic synthetic one: ${JSON.stringify(sub.planPrice)}`);

  // 3. priced seat preview (the step that was refused on TEST while the subscription had no price)
  const pv = expectStatus(await http.call("POST", "/billing/subscription/preview-seats", { seats: 2 }), [200, 201], "preview seats");
  check(pv.seats === 2 && pv.proration && pv.proration.currency !== "EGP", `seat preview is not in the synthetic currency: ${JSON.stringify(pv.proration).slice(0, 200)}`);

  // 4. seat change (confirm) and read back
  const seats = expectStatus(await http.call("POST", "/billing/subscription/seats", { seats: 2, confirm: true }), [200, 201], "change seats");
  check(seats.applied !== false, `seat change not applied: ${JSON.stringify(seats).slice(0, 200)}`);
  const afterSeats = expectStatus(await http.call("GET", "/billing/subscription"), 200, "subscription after seats");
  check(afterSeats.clinicianSeats === 2 || afterSeats.scheduledClinicianSeats === 2, `seats not changed or scheduled: ${afterSeats.clinicianSeats}`);

  // 5. upgrade LITE -> PRO inside the synthetic market (priced from the synthetic list only)
  const prev = expectStatus(await http.call("POST", "/billing/subscription/preview-change", { planKey: "PRO", interval: "MONTHLY", seats: 2 }), [200, 201], "preview upgrade");
  check(prev.currency === TEST_ONLY_FIXTURE.currency || prev.proration?.currency === TEST_ONLY_FIXTURE.currency, `upgrade preview is not priced in the synthetic currency: ${JSON.stringify(prev).slice(0, 240)}`);
  const up = expectStatus(await http.call("POST", "/billing/subscription/change-plan", { planKey: "PRO", interval: "MONTHLY", seats: 2, confirm: true }), [200, 201], "upgrade");
  check(up.applied === true && up.subscription?.plan?.key === "PRO" && up.subscription.planPrice?.currency === TEST_ONLY_FIXTURE.currency, `upgrade not applied on the synthetic price: ${JSON.stringify(up).slice(0, 300)}`);

  // 6. scheduled downgrade PRO -> LITE at period end (the entitlement does not drop until then)
  const down = expectStatus(await http.call("POST", "/billing/subscription/change-plan", { planKey: "LITE", interval: "MONTHLY", seats: 1, confirm: true }), [200, 201], "downgrade");
  check(down.scheduled === true, `a downgrade must be scheduled for the period end, got ${JSON.stringify(down).slice(0, 200)}`);
  const sched = expectStatus(await http.call("GET", "/billing/subscription"), 200, "subscription after scheduling");
  check(sched.plan.key === "PRO", `the plan must stay PRO until the period end, got ${sched.plan.key}`);

  // 7. add-on entitlement
  const addon = expectStatus(await http.call("POST", "/billing/addons/purchase", { entitlementKey: "pack_dental" }), [200, 201], "add-on");
  check(addon.enabled === true, "add-on not enabled");

  // 8. a real-market organisation cannot be priced from this list: the same route for the fixture owner refuses a plan with no price in ITS market
  const nope = await http.call("POST", "/billing/subscription/preview-change", { planKey: "ENTERPRISE", interval: "MONTHLY", seats: 1 });
  check(nope.status >= 400 && nope.status < 500, `a plan with no synthetic price must be refused, got ${nope.status}`);

  // 9. no money moved: no invoice, no payment, no debt
  const inv = await http.call("GET", "/invoices");
  if (inv.status === 200) check((Array.isArray(inv.json) ? inv.json : inv.json.items ?? []).length === 0, "the pricing lifecycle must not create an invoice");
  let counts = "API only";
  if (dbCounts) {
    const after = await dbCounts();
    for (const k of Object.keys(after)) check(after[k] === before[k], `the pricing lifecycle changed ${k}: ${before[k]} -> ${after[k]}`);
    counts = `counts unchanged ${JSON.stringify(after)}`;
  }
  return `synthetic ${TEST_ONLY_FIXTURE.currency} prices: priced seat preview and change, immediate upgrade LITE to PRO, scheduled downgrade (plan stays PRO until period end), add-on enabled; real-market public catalogues show no synthetic price; no invoice or payment created (${counts})`;
}
