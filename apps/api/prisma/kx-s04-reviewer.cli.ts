/** Runs ensure/retire/status of the S04 Demo-only reviewer (W596). Env: KX_S04_REVIEWER_ACTION=ensure|retire|status, KX_S04_REVIEWER_PASSWORD (ensure only). Never prints the password. */
import { createPrismaClient } from "../src/prisma/create-prisma-client";
import { ensureS04Reviewer, retireS04Reviewer, s04ReviewerStatus } from "./kx-s04-reviewer.seed";

async function main() {
  const prisma = createPrismaClient();
  try {
    const action = process.env.KX_S04_REVIEWER_ACTION;
    if (action === "ensure") await ensureS04Reviewer(prisma, process.env.KX_S04_REVIEWER_PASSWORD ?? "");
    else if (action === "retire") await retireS04Reviewer(prisma);
    else if (action === "status") await s04ReviewerStatus(prisma);
    else throw new Error("KX_S04_REVIEWER_ACTION must be ensure, retire or status");
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((e) => { console.error("kx-s04-reviewer failed:", e instanceof Error ? (e.message || e.name) : "unknown error"); process.exit(1); });
