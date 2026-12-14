#!/usr/bin/env npx tsx
/**
 * §08A Ops dry-run for TEST_EG_UNDERCUT_20 PlanPrice publish.
 * Default: print intended rows only. Never mutates null-cohort / grandfathered planPriceId.
 *
 * APPLY=1 requires PLATFORM admin JWT + TEST API URL and still refuses production hosts.
 */
import { buildSectorUndercutMatrix, EG_MARKET_SCAN_SEED_2026_12_14 } from "../apps/api/src/business-growth/config/egypt-undercut.core";

const matrix = buildSectorUndercutMatrix(EG_MARKET_SCAN_SEED_2026_12_14);
const payload = {
  cohortKey: "TEST_EG_UNDERCUT_20",
  published: false,
  apply: process.env.APPLY === "1",
  rows: matrix.map((r) => ({
    sector: r.sector,
    targetMinor: r.targetMinor,
    priorListMinor: r.kiorlyPriorListMinor,
    action:
      r.targetMinor == null
        ? "SKIP_NO_FLOOR"
        : r.kiorlyPriorListMinor != null && r.targetMinor >= r.kiorlyPriorListMinor
          ? "KEEP_PRIOR_LIST"
          : "CREATE_COHORT_PLAN_PRICE_ONLY",
    gapNote: r.gapNote,
  })),
};

console.log(JSON.stringify(payload, null, 2));

if (payload.apply) {
  const host = process.env.API_BASE_URL ?? "";
  if (!host.includes("test.kiorly") && !host.includes("localhost") && !host.includes("127.0.0.1")) {
    console.error("REFUSED: APPLY=1 only against TEST/local API_BASE_URL");
    process.exit(2);
  }
  if (!process.env.SMOKE_LOGIN_EMAIL || !process.env.PLATFORM_ADMIN_TOKEN) {
    console.error("REFUSED: need SMOKE_LOGIN_EMAIL or PLATFORM_ADMIN_TOKEN for APPLY");
    process.exit(3);
  }
  console.error("APPLY path not executed in this agent run — maker-checker PlanPrice API not called without Ops approval.");
  process.exit(4);
}

process.exit(0);
