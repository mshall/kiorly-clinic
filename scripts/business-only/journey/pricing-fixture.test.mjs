// W529: negative controls of the TEST_ONLY pricing lifecycle checks (the green path is exercised by run.mjs step S16T against the real API).
import assert from "node:assert/strict";
import { test } from "node:test";
import { runPricingLifecycle } from "./pricing-fixture.mjs";

const fake = (routes) => () => ({ token: null, call: async (m, p) => { const r = routes[`${m} ${p}`]; if (!r) return { status: 404, json: {} }; return typeof r === "function" ? r() : r; } });

test("a real-market public catalogue that exposes an XTS price is refused", async () => {
  const makeHttp = fake({ "GET /public/plans?market=EG": { status: 200, json: { plans: [{ prices: [{ currency: "XTS", amount: "100" }] }] } } });
  await assert.rejects(() => runPricingLifecycle({ makeHttp, email: "a@b.c", password: "x" }), /exposes the synthetic fixture/);
});

test("a TEST_ONLY market catalogue that lists the cohort-tagged prices publicly is refused", async () => {
  const makeHttp = fake({
    "GET /public/plans?market=EG": { status: 200, json: { plans: [] } },
    "GET /public/plans?market=TEST_ONLY": { status: 200, json: { plans: [{ prices: [{ currency: "EGP" }] }] } },
  });
  await assert.rejects(() => runPricingLifecycle({ makeHttp, email: "a@b.c", password: "x" }), /must not be in any public catalogue/);
});
