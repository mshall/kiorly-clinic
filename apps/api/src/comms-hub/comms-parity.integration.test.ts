/**
 * CM02 end to end on a real database: SHADOW mode stores the hub's dry-run decision on each legacy message, and the parity report counts it per family.
 * Nothing is switched: the organisation's hub mode and the legacy send are untouched.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { commsClient } from "@kiorly/engines";
import { MessageChannel } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { buildWorld, cleanup, seedVisit, type World } from "../home-visits/hv-test-kit";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { CommsHubService } from "./comms-hub.service";
import { commsParityReport } from "./comms-parity";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);

describe("CM02 SHADOW parity end to end", () => {
  let w: World;
  let hub: CommsHubService;
  let decide: (body: Record<string, unknown>) => Record<string, unknown> = () => ({});
  before(async () => {
    await prisma.$connect();
    w = await buildWorld(prisma, `${suffix}cp`);
    const http: commsClient.CommsHttp = async (r) => {
      const body = JSON.parse(r.body ?? "{}");
      return { status: 202, headers: {}, body: JSON.stringify({ communicationId: "cm_x", status: "ACCEPTED", plannedChannels: body.channels ?? ["WHATSAPP"], dryRun: true, ...decide(body) }) };
    };
    const saved = { ...process.env };
    Object.assign(process.env, { KIORLY_COMMS_URL: "http://hub.invalid", KIORLY_COMMS_SECRET: "comms_dev_secret_change_me" });
    hub = new CommsHubService(p, { isEnabled: async () => true } as never, new AuditService(p), http);
    process.env = saved;
  });
  after(async () => {
    await cleanup(prisma, w.tenantId);
    await prisma.$disconnect();
  });

  it("matching and differing hub decisions are stored on the rows and reported per family; nothing is switched", async () => {
    const since = new Date(Date.now() - 1000);
    const { appt } = await seedVisit(prisma, w, { start: new Date(Date.now() + 86_400_000) }); // the hub builds the template variables from the appointment
    const mk = (templateKey: string) => prisma.outboundMessage.create({ data: { tenantId: w.tenantId, patientId: w.patient.id, appointmentId: appt.id, channel: MessageChannel.WHATSAPP, templateKey, toPhone: "+201055512345", body: "synthetic", variablesJson: {}, status: "SENT" } });
    const same = await mk("appointment_reminder_whatsapp");
    const differs = await mk("appointment_confirm");
    await hub.shadow(same as never, { channel: MessageChannel.WHATSAPP, suppressed: false });
    decide = () => ({ plannedChannels: ["SMS"] });
    await hub.shadow(differs as never, { channel: MessageChannel.WHATSAPP, suppressed: false });
    const r = await commsParityReport(prisma, { from: since, to: new Date(Date.now() + 1000), tenantId: w.tenantId, minSample: 1 });
    assert.equal(r.families.reminders.shadowed, 1);
    assert.equal(r.families.reminders.verdict, "PARITY_HOLDS");
    assert.equal(r.families.confirmations.mismatches, 1);
    assert.equal(r.families.confirmations.verdict, "MISMATCHES");
    assert.deepEqual(r.families.confirmations.sampleMismatchIds, [differs.id]);
    const t = await prisma.tenant.findUniqueOrThrow({ where: { id: w.tenantId }, select: { commsHubMode: true } });
    assert.notEqual(t.commsHubMode, "PRIMARY", "the report switches nothing");
    assert.equal((await prisma.outboundMessage.findUniqueOrThrow({ where: { id: same.id } })).status, "SENT", "the legacy send is untouched");
  });
});
