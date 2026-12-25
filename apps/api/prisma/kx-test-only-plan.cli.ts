/** Runs ensure/retire of the synthetic TEST_ONLY pricing fixture (W529). Env: KX_TEST_ONLY_PLAN_ACTION=ensure|retire, KX_TEST_ONLY_PLAN_OWNER_PASSWORD (ensure only). Never prints the password. */
import { createPrismaClient } from "../src/prisma/create-prisma-client";
import { ensureTestOnlyPricingFixture, retireTestOnlyPricingFixture } from "./kx-test-only-plan.seed";

async function main() {
  const prisma = createPrismaClient();
  try {
    const action = process.env.KX_TEST_ONLY_PLAN_ACTION;
    if (action === "ensure") await ensureTestOnlyPricingFixture(prisma, process.env.KX_TEST_ONLY_PLAN_OWNER_PASSWORD ?? "");
    else if (action === "retire") await retireTestOnlyPricingFixture(prisma);
    else throw new Error("KX_TEST_ONLY_PLAN_ACTION must be ensure or retire");
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((e) => { console.error("kx-test-only-plan failed:", e instanceof Error ? (e.message || e.stack) : e); process.exit(1); });
