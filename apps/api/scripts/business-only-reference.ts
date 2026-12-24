/**
 * Business-only journey bootstrap (W163): the REFERENCE data an empty environment needs (plan catalogue; the Egypt market comes from migrations)
 * plus one synthetic platform reviewer (tenantId null) who stands in for Kiorly operations when documents are verified.
 * Creates NO tenant, clinic, patient or provider: the journey registers those through the public API. Synthetic data only; refuses a non-local database.
 */
import * as bcrypt from "bcryptjs";
import { UserRole } from "@prisma/client";
import { createPrismaClient } from "../src/prisma/create-prisma-client";
import { ensurePlanCatalog } from "../prisma/plan-catalog-seed";

const url = process.env.DATABASE_URL ?? "";
if (!/@(127\.0\.0\.1|localhost|\[::1\]|postgres)[:/]/.test(url)) { console.error("refusing: DATABASE_URL is not a local or CI database"); process.exit(2); }
const reviewerEmail = process.env.BO_REVIEWER_EMAIL ?? "bo.reviewer@example.com";
const reviewerPassword = process.env.BO_REVIEWER_PASSWORD ?? "";
if (reviewerPassword.length < 12) { console.error("BO_REVIEWER_PASSWORD (synthetic, 12+ chars) is required"); process.exit(2); }
const prisma = createPrismaClient();
(async () => {
  await ensurePlanCatalog(prisma);
  await prisma.user.create({ data: { tenantId: null, email: reviewerEmail, passwordHash: bcrypt.hashSync(reviewerPassword, 10), displayName: "Synthetic Platform Reviewer", role: UserRole.PLATFORM_SUPER_ADMIN } });
  console.log("business-only reference ok");
  await prisma.$disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
