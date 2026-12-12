/**
 * Read-only identity adoption report. Usage: npx tsx scripts/identity-dry-run.ts [--tenant <id>]
 * Prints mapping keys and counts only (no names, no registration numbers). Writes nothing.
 */
import { dryRunMapping } from "@kiorly/contracts";
import { clinicIdentityRecords } from "../src/identity-adoption/adapter";
import { createPrismaClient } from "../src/prisma/create-prisma-client";
import { registryResolver } from "../src/identity-adoption/resolver";

async function main() {
  const i = process.argv.indexOf("--tenant");
  const prisma = createPrismaClient();
  try {
    console.log(JSON.stringify(await dryRunMapping(await clinicIdentityRecords(prisma, i > 0 ? process.argv[i + 1] : undefined), registryResolver())));
  } finally {
    await prisma.$disconnect();
  }
}
if (require.main === module) main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(2); });
