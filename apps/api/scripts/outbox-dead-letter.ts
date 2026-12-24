/**
 * F-03 dead-letter report and bulk replay for the Clinic outbox. Usage:
 *   npx tsx scripts/outbox-dead-letter.ts report [--tenant <id>] [--type A,B] [--from <ISO>] [--to <ISO>] [--json]
 *   npx tsx scripts/outbox-dead-letter.ts replay [--tenant <id>] [--type A,B] [--from <ISO>] [--to <ISO>] [--limit 500] [--yes]
 * `report` is read only and prints counts per event type and target with the oldest and newest creation time (no payloads, no ids).
 * `replay` is a dry run unless --yes is given. It moves DEAD rows back to PENDING with a fresh retry horizon; the running dispatcher then sends them
 * oldest first per aggregate, bounded concurrency, behind the breaker. Receivers dedupe on the event id, so a replay is safe.
 * Exit code: 0 ok, 2 error.
 */
import { createPrismaClient } from "../src/prisma/create-prisma-client";
import { OutboxDispatcherService, type DeadLetterFilter } from "../src/messaging/outbox-dispatcher.service";
import type { PrismaService } from "../src/prisma/prisma.service";


export function parseDeadLetterFilter(argv: string[]): DeadLetterFilter & { limit?: number } {
  const get = (n: string) => { const i = argv.indexOf(n); return i > 0 ? argv[i + 1] : undefined; };
  const date = (n: string) => { const v = get(n); if (!v) return undefined; const d = new Date(v); if (Number.isNaN(d.getTime())) throw new Error(`bad ${n}`); return d; };
  const type = get("--type");
  const limit = get("--limit");
  return { tenantId: get("--tenant"), types: type ? type.split(",").map((t) => t.trim()).filter(Boolean) : undefined, from: date("--from"), to: date("--to"), ...(limit ? { limit: Number(limit) } : {}) };
}

async function main(): Promise<void> {
  const cmd = process.argv[2];
  const prisma = createPrismaClient();
  try {
    const dispatcher = new OutboxDispatcherService(prisma as unknown as PrismaService, {} as never);
    const filter = parseDeadLetterFilter(process.argv.slice(3));
    if (cmd === "report") {
      const r = await dispatcher.deadLetterReport(filter);
      console.log(process.argv.includes("--json") ? JSON.stringify(r, null, 2) : `DEAD total ${r.total}\n${r.groups.map((g) => `${g.count}\t${g.type}\t${g.target}\t${g.oldestCreatedAt} .. ${g.newestCreatedAt}`).join("\n")}`);
    } else if (cmd === "replay") {
      const r = await dispatcher.replayDead({ ...filter, dryRun: !process.argv.includes("--yes") });
      console.log(JSON.stringify(r));
    } else {
      console.error("usage: outbox-dead-letter.ts report|replay [filters] (see file header)");
      process.exitCode = 2;
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1]?.endsWith("outbox-dead-letter.ts")) main().catch((e) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(2); });
