/**
 * ADR-101 F4b (contracts 1.44.0): Clinic sign-in codes through the Kiorly hub, under clinic.comms_via_hub. Real Postgres (private database), fake hub
 * over the injected http port, the legacy WhatsApp sender observed through the mock dev inbox. Asserts:
 *  - OFF and SHADOW: the legacy sender only; nothing reaches the hub (a dryRun would still carry the code);
 *  - PRIMARY: one SIGNED request at once (purpose OTP, clinic.otp, variables { code }, SECURITY basis, expiry <= 5 minutes, idempotency key and
 *    recipient ref = otp_<challenge id> with no phone or code in them), the legacy sender is not used, the code verifies;
 *  - the final outbox row keeps neither the code nor the phone;
 *  - hub down or refusing: the row is closed FAILED at once (never sent later), the legacy sender is used, nothing waits in the queue;
 *  - signup (no organisation yet) follows the flag's global value; the code never appears in a log line.
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { Logger } from "@nestjs/common";
import { commsClient } from "@kiorly/engines";
import { AuditService } from "../audit/audit.service";
import { AuthOtpChallengeService } from "../auth/auth-otp-challenge.service";
import { DevInboxRecorder } from "../messaging/dev-inbox.recorder";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { CommsHubService } from "./comms-hub.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const audit = new AuditService(p);
const config = { get: () => undefined } as never;

function fakeHub() {
  const calls: Array<Record<string, any>> = [];
  const st = { down: false, httpStatus: 202 };
  const http: commsClient.CommsHttp = async (r) => {
    if (st.down) throw new Error("ECONNREFUSED");
    const body = JSON.parse(r.body ?? "{}");
    calls.push({ ...body, _headers: r.headers });
    if (st.httpStatus >= 400) return { status: st.httpStatus, headers: {}, body: JSON.stringify({ code: "TEMPLATE_UNKNOWN", message: "synthetic" }) };
    return { status: 202, headers: {}, body: JSON.stringify({ communicationId: `cm_${calls.length}`, status: "ACCEPTED", plannedChannels: ["WHATSAPP"] }) };
  };
  return { calls, http, st };
}
function hub(flag: { org: boolean; global: boolean }, http: commsClient.CommsHttp) {
  const saved = { ...process.env };
  Object.assign(process.env, { KIORLY_COMMS_URL: "http://hub.invalid", KIORLY_COMMS_SECRET: "comms_dev_secret_change_me", KIORLY_COMMS_CALLBACK_SECRET: "cb" });
  const s = new CommsHubService(p, { isEnabled: async () => flag.org, isEnabledForUser: async (t: string | null) => (t ? flag.org : flag.global) } as never, audit, http);
  process.env = saved;
  return s;
}

describe("ADR-101 F4b: Clinic OTP through the communication hub", () => {
  const stamp = Date.now();
  let tenantId = ""; let n = 0;
  const legacy: Array<{ toAddress?: string; bodyText?: string }> = [];
  const logs: string[] = [];
  const realRecord = DevInboxRecorder.record;
  const phone = () => `2010${String(stamp).slice(-6)}${String(++n).padStart(2, "0")}`;
  const setMode = (m: "SHADOW" | "PRIMARY") => prisma.tenant.update({ where: { id: tenantId }, data: { commsHubMode: m } });

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `F4B ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    DevInboxRecorder.record = (async (i: { toAddress?: string; bodyText?: string }) => { legacy.push(i); return null; }) as never;
    Logger.overrideLogger({ log: (m: unknown) => { logs.push(String(m)); }, warn: (m: unknown) => { logs.push(String(m)); }, error: (m: unknown) => { logs.push(String(m)); }, debug: () => undefined, verbose: () => undefined });
  });
  beforeEach(() => { legacy.length = 0; });
  after(async () => {
    DevInboxRecorder.record = realRecord;
    Logger.overrideLogger(["log", "warn", "error"]);
    await prisma.commsOutbox.deleteMany({ where: { idempotencyKey: { startsWith: "otp_" }, createdAt: { gte: new Date(stamp - 60_000) } } }).catch(() => undefined);
    await prisma.otpChallenge.deleteMany({ where: { phone: { startsWith: `2010${String(stamp).slice(-6)}` } } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("OFF (flag off) and SHADOW: the legacy sender only; nothing reaches the hub", async () => {
    for (const [flag, mode] of [[false, null], [true, "SHADOW"]] as const) {
      if (mode) await setMode(mode);
      const h = fakeHub();
      await new AuthOtpChallengeService(p, config, hub({ org: flag, global: false }, h.http)).sendOtp(phone(), "mfa", undefined, tenantId);
      assert.equal(h.calls.length, 0, `${mode ?? "OFF"}: no hub call (an OTP is never shadowed)`);
      assert.equal(legacy.length, 1);
      legacy.length = 0;
    }
  });

  it("PRIMARY: one signed request at once, legacy not used, the code verifies, and the final row keeps neither code nor phone", async () => {
    await setMode("PRIMARY");
    const h = fakeHub();
    const svc = new AuthOtpChallengeService(p, config, hub({ org: true, global: false }, h.http));
    const ph = phone();
    await svc.sendOtp(ph, "mfa", undefined, tenantId);
    assert.equal(legacy.length, 0);
    assert.equal(h.calls.length, 1, "sent at once, not on a later tick");
    const c = h.calls[0]!;
    const challenge = await prisma.otpChallenge.findFirstOrThrow({ where: { phone: ph }, orderBy: { createdAt: "desc" } });
    assert.deepEqual([c.purpose, c.templateKey, c.consent.basis, c.idempotencyKey, c.recipient.ref, c.recipient.kind, c.recipient.phone], ["OTP", "clinic.otp", "SECURITY", `otp_${challenge.id}`, `otp_${challenge.id}`, "STAFF", `+${ph}`]);
    assert.ok(/^\d{6}$/.test(c.variables.code));
    assert.notEqual(c.dryRun, true);
    assert.ok(c._headers && Object.keys(c._headers).some((k) => /signature/i.test(k)), "a signed request");
    assert.ok(Date.parse(c.expiresAt) - Date.now() <= 5 * 60_000 + 2_000, "expires with the code (5 minutes at most)");
    assert.ok(!c.idempotencyKey.includes(ph) && !c.idempotencyKey.includes(c.variables.code));
    await svc.verifyOtp(ph, c.variables.code, "mfa");
    const row = await prisma.commsOutbox.findFirstOrThrow({ where: { idempotencyKey: `otp_${challenge.id}` } });
    assert.equal(row.state, "SENT");
    const stored = JSON.stringify(row.request);
    assert.ok(!stored.includes(c.variables.code) && !stored.includes(ph), "no code and no phone in the final row");
    assert.deepEqual((row.request as { recipient: unknown }).recipient, { ref: `otp_${challenge.id}`, kind: "STAFF" });
    assert.ok(!logs.some((l) => l.includes(c.variables.code)), "the code is never logged");
  });

  it("hub down or refusing: the row is closed FAILED at once (never sent later), stripped, and the legacy sender delivers the code", async () => {
    await setMode("PRIMARY");
    for (const mode of ["down", "refused"] as const) {
      legacy.length = 0;
      const h = fakeHub();
      if (mode === "down") h.st.down = true; else h.st.httpStatus = 422;
      const comms = hub({ org: true, global: false }, h.http);
      const ph = phone();
      await new AuthOtpChallengeService(p, config, comms).sendOtp(ph, "mfa", undefined, tenantId);
      assert.equal(legacy.length, 1, `${mode}: legacy fallback`);
      const challenge = await prisma.otpChallenge.findFirstOrThrow({ where: { phone: ph }, orderBy: { createdAt: "desc" } });
      const row = await prisma.commsOutbox.findFirstOrThrow({ where: { idempotencyKey: `otp_${challenge.id}` } });
      assert.equal(row.state, "FAILED");
      assert.ok(!JSON.stringify(row.request).includes(ph) && !("variables" in (row.request as object)), `${mode}: stripped`);
      h.st.down = false; h.st.httpStatus = 202;
      const before0 = h.calls.length;
      await prisma.commsOutbox.update({ where: { id: row.id }, data: { nextAttemptAt: new Date(0) } });
      await comms.tick();
      assert.equal(h.calls.filter((x) => x.idempotencyKey === `otp_${challenge.id}`).length - (mode === "refused" ? 1 : 0), 0, `${mode}: a closed code is never delivered late`);
      void before0;
    }
  });

  it("signup (no organisation yet) follows the flag's global value", async () => {
    const h = fakeHub();
    const { SignupOtpService } = await import("../signup/signup-otp.service");
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const markets = { assertMarketForNewTenant: async () => undefined } as never;
    const off = new SignupOtpService(p, markets, {} as never, config, hub({ org: false, global: false }, h.http));
    const on = new SignupOtpService(p, markets, {} as never, config, hub({ org: false, global: true }, h.http));
    const local = `010${String(stamp).slice(-6)}${String(++n).padStart(2, "0")}`.slice(0, 11);
    await off.sendOtp({ phone: local, market: market.code });
    assert.equal(h.calls.length, 0);
    assert.equal(legacy.length, 1);
    legacy.length = 0;
    const local2 = `011${String(stamp).slice(-6)}${String(++n).padStart(2, "0")}`.slice(0, 11);
    const r = await on.sendOtp({ phone: local2, market: market.code });
    assert.equal(h.calls.length, 1);
    assert.equal(h.calls[0]!.recipient.kind, "PROSPECT");
    assert.equal(r.channel, "hub");
    assert.equal(legacy.length, 0);
    await prisma.otpChallenge.deleteMany({ where: { phone: { in: [`20${local.slice(1)}`, `20${local2.slice(1)}`] } } }).catch(() => undefined);
  });
});
