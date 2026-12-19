import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcryptjs";

/**
 * The demo tenants' marketplace-attributed bookings need a PlatformIntegrationClient row to point at.
 * Deployed environments run with PRISMA_SEED_ENSURE_DEMO_PASSWORDS=false, where the base seed (correctly) never creates the
 * published kx_dev_client credential. Use that client when it exists; otherwise create a demo-only, already DEACTIVATED
 * client whose random secret is never stored or printed, so no usable credential is created.
 */
export async function ensureDemoMarketplaceClient(prisma: PrismaClient): Promise<{ id: string }> {
  const dev = await prisma.platformIntegrationClient.findUnique({ where: { clientKey: "kx_dev_client" } });
  if (dev) return dev;
  const key = "kx_demo_attribution_client";
  const existing = await prisma.platformIntegrationClient.findUnique({ where: { clientKey: key } });
  if (existing) return existing;
  return prisma.platformIntegrationClient.create({
    data: {
      name: "Demo attribution client (deactivated, no usable secret)",
      clientKey: key,
      secretHash: await bcrypt.hash(randomBytes(32).toString("hex"), 12),
      scopes: ["MARKETPLACE"],
      deactivatedAt: new Date(),
    },
  });
}
