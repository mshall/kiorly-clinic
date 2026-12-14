import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCommissionLedger, earnedCommissionMinor } from "./commission-milestones.core";

test("20/40/40 milestone split and earn on events", () => {
  const lines = buildCommissionLedger({
    totalCommissionMinor: 1000,
    events: [
      { key: "FIRST_PAYMENT", occurredAt: new Date("2026-01-01") },
      { key: "ACTIVATION", occurredAt: new Date("2026-01-15") },
    ],
    asOf: new Date("2026-01-20"),
  });
  assert.equal(lines.reduce((s, l) => s + l.amountMinor, 0), 1000);
  assert.equal(earnedCommissionMinor(lines), 600);
  assert.equal(lines.find((l) => l.key === "DAY_90_RETAINED")?.status, "PENDING");
});

test("rejects rules that do not sum to 100", () => {
  assert.throws(() =>
    buildCommissionLedger({
      totalCommissionMinor: 100,
      rules: [{ key: "FIRST_PAYMENT", portionPercent: 50 }],
      events: [],
    }),
  );
});
