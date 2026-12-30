/** Runs the Q-786 Demo-only fresh S04 applicant create action. Env: KX_S04_APPLICANT_ACTION=create, KX_S04_APPLICANT_PASSWORD (>= 16 chars). Never prints the password. */
import { createPrismaClient } from "../src/prisma/create-prisma-client";
import { createFreshS04Applicant } from "./kx-s04-applicant.seed";

async function main() {
  const prisma = createPrismaClient();
  try {
    const action = process.env.KX_S04_APPLICANT_ACTION;
    if (action === "create") await createFreshS04Applicant(prisma, process.env.KX_S04_APPLICANT_PASSWORD ?? "");
    else throw new Error("KX_S04_APPLICANT_ACTION must be create");
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((e) => { console.error("kx-s04-applicant failed:", e instanceof Error ? (e.message || e.name) : "unknown error"); process.exit(1); });
