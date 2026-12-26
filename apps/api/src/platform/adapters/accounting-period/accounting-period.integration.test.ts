/**
 * D-FIN-PERIOD-CLOSE-1 U2 (Clinic accounting-period adapter) on real PostgreSQL (private DB per suite), synthetic data only.
 * Covers A-1, A-2, A-5, A-8, A-9, A-10, A-11, A-15, A-21.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ExpenseStatus, PaymentMethod, Prisma, RevenueStatus, UserRole } from "@prisma/client";
import { DateTime } from "luxon";
import { accountingPeriod, auditChain } from "@kiorly/engines";
import type { AuditService } from "../../../audit/audit.service";
import type { JwtUser } from "../../../auth/jwt-user";
import { postRevenue } from "../../../compliance/post-revenue";
import { reducePostedRevenueNet, voidPostedRevenues, detachRevenueFromEncounter } from "../../../compliance/void-revenue-adjustments";
import type { FeatureFlagsService } from "../../../feature-flags/feature-flags.service";
import { createPrismaClient } from "../../../prisma/create-prisma-client";
import type { PrismaService } from "../../../prisma/prisma.service";
import { AdminDataExplorerService } from "../../../admin/data-explorer/admin-data-explorer.service";
import { ExpensesService } from "../../../expenses/expenses.service";
import { OpsDepthDailyCloseService, OPS_DEPTH_FLAG } from "../../../ops-depth/ops-depth-daily-close.service";
import { OpsDepthPeriodAdjustmentService, PERIOD_ADJUSTMENT_FLAG } from "../../../ops-depth/ops-depth-period-adjustment.service";
import { verifyTransitionChain } from "./accounting-period-audit";
import { ACCOUNTING_FLAG_KEYS } from "./accounting-period-flags";
import { assertPostingAllowed, PeriodPostingRefusedException, type PeriodGuardDb } from "./accounting-period-guard";
import { AccountingPeriodService } from "./accounting-period.service";
import { CountryAccountingPolicyService } from "./country-accounting-policy.service";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const accounting = new AccountingPeriodService(svc);
const TZ = "Africa/Cairo";
const stamp = Date.now();

const code = (c: string) => (e: { response?: { code?: string }; code?: string }) => e.response?.code === c || (e as { code?: string }).code === c;
const localAt = (day: string, hour: number, minute = 0) => DateTime.fromISO(day, { zone: TZ }).set({ hour, minute }).toJSDate();

describe("Accounting Period Engine U2 adapter — Clinic (real PostgreSQL)", () => {
  let tenantId = "";
  let clinicId = "";
  let tenantB = "";
  let clinicB = "";
  let finance: JwtUser;
  let groupAdmin: JwtUser;
  let patientId = "";
  let keyN = 0;
  const key = (p = "k") => `${p}-${stamp}-${++keyN}`;

  const daily = async (day: string, state = "OPEN", version = 1, ledger = clinicId, tenant = tenantId) => {
    const span = accountingPeriod.dailyPeriodForDate(day, TZ);
    return prisma.accountingPeriod.create({
      data: {
        tenantId: tenant, ledgerId: ledger, branchKey: "", kind: "DAILY_OPERATIONAL", calendarVersion: null, label: span.label,
        localStart: span.localStart, localEnd: span.localEnd, startsAt: new Date(span.startsAtMs), endsAt: new Date(span.endsAtMs),
        timeZone: TZ, state, version, reopenCount: 0,
      },
    });
  };
  const monthly = async (localStart: string, localEnd: string, state = "OPEN", label = "TEST-M") =>
    prisma.accountingPeriod.create({
      data: {
        tenantId, ledgerId: clinicId, branchKey: "", kind: "MONTH", label, localStart, localEnd,
        startsAt: new Date(accountingPeriod.startOfLocalDayMs(localStart, TZ)), endsAt: new Date(accountingPeriod.startOfLocalDayMs(localEnd, TZ)),
        timeZone: TZ, state, version: 1, reopenCount: 0,
      },
    });
  const directRevenue = async (day: string, amount = 100, currency = "EGP", ledger = clinicId, tenant = tenantId, hour = 12) =>
    (
      await prisma.revenueEntry.create({
        data: {
          tenantId: tenant, clinicId: ledger, category: "SERVICE", description: "u2 fixture", grossAmount: amount, taxAmount: 0, netAmount: amount,
          currency, postedAt: localAt(day, hour), status: RevenueStatus.POSTED,
        },
      })
    ).id;
  const resetRollout = async () => {
    await prisma.tenantFeatureFlag.deleteMany({ where: { tenantId, key: { in: Object.values(ACCOUNTING_FLAG_KEYS) } } });
    await accounting.savePolicy(tenantId, clinicId, { guardMode: "SHADOW" });
  };
  const setFlag = async (k: string, enabled: boolean) => {
    await prisma.tenantFeatureFlag.upsert({ where: { tenantId_key: { tenantId, key: k } }, create: { tenantId, key: k, enabled }, update: { enabled } });
  };
  const enforce = async () => {
    await accounting.savePolicy(tenantId, clinicId, { guardMode: "ENFORCE" });
  };
  const chainOk = async (ledger = clinicId, tenant = tenantId) => {
    const rows = await prisma.periodTransition.findMany({ where: { tenantId: tenant, ledgerId: ledger }, orderBy: { seq: "asc" } });
    const mapped = rows.map((r) => accounting.toAuditRow(r));
    const v = verifyTransitionChain(mapped);
    assert.equal(v.ok, true, `chain broken: ${JSON.stringify(v)}`);
    return { rows, mapped, v };
  };

  let baseTenantId = "";
  before(async () => {
    await prisma.$connect();
    let base = await prisma.clinic.findFirst({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    if (!base) {
      // Empty private test database: create the minimum synthetic organisation the Clinic schema needs.
      const tb = await prisma.tenant.create({ data: { name: `U2 base ${stamp}`, deploymentCell: "test", marketId: null } });
      baseTenantId = tb.id;
      await prisma.clinic.create({ data: { tenantId: tb.id, nameEn: "U2 base", nameAr: "فرع", country: "EG", city: "Cairo", addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/u2-base", timezone: TZ, phone: "+201055500000", email: `u2.base.${stamp}@example.com`, licenseNumber: `U2BASE-${stamp}`, defaultCurrency: "EGP" } });
      base = await prisma.clinic.findFirstOrThrow({ where: { tenantId: tb.id }, include: { tenant: true } });
    }
    tenantId = (await prisma.tenant.create({ data: { name: `U2 period ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    const mkClinic = async (tenant: string, tag: string) =>
      (
        await prisma.clinic.create({
          data: { tenantId: tenant, nameEn: `U2 ${tag} ${stamp}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: `https://maps.example/u2-${tag}`, timezone: TZ, phone: base.phone, email: `u2.${tag}.${stamp}@example.com`, licenseNumber: `U2-${tag}-${stamp}`, defaultCurrency: "EGP" },
        })
      ).id;
    clinicId = await mkClinic(tenantId, "a");
    tenantB = (await prisma.tenant.create({ data: { name: `U2 period B ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    clinicB = await mkClinic(tenantB, "b");
    const u = await prisma.user.create({ data: { tenantId, email: `u2.fin.${stamp}@example.com`, passwordHash: "x", displayName: "Fin", role: UserRole.FINANCE_OFFICER } });
    finance = { userId: u.id, tenantId, email: u.email, role: UserRole.FINANCE_OFFICER, additionalRoles: [] } as unknown as JwtUser;
    const ga = await prisma.user.create({ data: { tenantId, email: `u2.ga.${stamp}@example.com`, passwordHash: "x", displayName: "GA", role: UserRole.GROUP_ADMIN } });
    groupAdmin = { userId: ga.id, tenantId, email: ga.email, role: UserRole.GROUP_ADMIN, additionalRoles: [] } as unknown as JwtUser;
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `U2-${stamp}`, firstNameEn: "Syn", lastNameEn: "Thetic", gender: "UNKNOWN", phone: "+201055500001" } })).id;
  });

  after(async () => {
    for (const t of [tenantId, tenantB].filter(Boolean)) {
      await prisma.periodException.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.periodReopenRequest.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.periodAdjustmentLink.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.accountingPeriod.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.accountingPolicy.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.fiscalCalendar.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.countryAccountingPolicy.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.outboxEvent.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.revenueAmendmentHistory.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.auditLog.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    if (baseTenantId) await prisma.tenant.delete({ where: { id: baseTenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  // ------------------------------------------------------------------------------------------------------------ A-21
  it("A-21 shadow is the default everywhere: a closed-period post is allowed and records WOULD_REFUSE + guard event; flag OFF restores today's behaviour", async () => {
    await resetRollout();
    const day = "2027-01-10";
    const period = await daily(day, "HARD_CLOSED");
    const before = await prisma.periodTransition.count({ where: { tenantId, ledgerId: clinicId } });
    const outBefore = await prisma.outboxEvent.count({ where: { tenantId } });
    // default flags + SHADOW policy => SHADOW: the write is never refused
    const posted = await prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, category: "SERVICE", grossAmount: 100, taxAmount: 0, netAmount: 100, currency: "EGP", postedAt: localAt(day, 12), actorUserId: finance.userId, actorRole: UserRole.FINANCE_OFFICER }));
    assert.ok(posted.revenueEntryId);
    const rows = await prisma.periodTransition.findMany({ where: { tenantId, periodId: period.id }, orderBy: { seq: "asc" } });
    assert.equal(rows.length, 1);
    assert.deepEqual([rows[0].decision, rows[0].code, rows[0].mode, rows[0].writeSite, rows[0].actorRole], ["WOULD_REFUSE", "POSTING_PERIOD_CLOSED", "SHADOW", "revenue.post", "FINANCE_MANAGER"]);
    assert.equal(rows[0].actorId, finance.userId);
    assert.equal(rows[0].hashPrev, auditChain.GENESIS);
    const events = await prisma.outboxEvent.findMany({ where: { tenantId, type: "accounting.guard.decision_audited.v1" } });
    assert.equal(events.length, 1);
    const payload = events[0].payload as Record<string, unknown>;
    assert.deepEqual([payload.mode, payload.decision, payload.refusalCode, payload.writeSite, payload.count, payload.eventVersion, payload.sourceProduct], ["SHADOW", "WOULD_REFUSE", "POSTING_PERIOD_CLOSED", "revenue.post", 1, 1, "clinic"]);
    assert.ok(!("patientId" in payload) && !("entryId" in payload));
    await chainOk();

    // engine flag OFF: no period read, no audit row, no event, write proceeds exactly as before
    await setFlag(ACCOUNTING_FLAG_KEYS.engine, false);
    const beforeRows = await prisma.periodTransition.count({ where: { tenantId, ledgerId: clinicId } });
    const beforeEvents = await prisma.outboxEvent.count({ where: { tenantId } });
    const again = await prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, category: "SERVICE", grossAmount: 50, taxAmount: 0, netAmount: 50, currency: "EGP", postedAt: localAt(day, 13), actorUserId: finance.userId, actorRole: UserRole.FINANCE_OFFICER }));
    assert.ok(again.revenueEntryId);
    assert.equal(await prisma.periodTransition.count({ where: { tenantId, ledgerId: clinicId } }), beforeRows);
    assert.equal(await prisma.outboxEvent.count({ where: { tenantId } }), beforeEvents);
    // dual-write also off: recordDailyClose is a no-op, no period row is created
    const noDual = await prisma.$transaction((tx) => accounting.recordDailyClose(tx, { tenantId, ledgerId: clinicId, day: "2027-01-11", timezone: TZ, actor: { id: finance.userId, role: "FINANCE_MANAGER" }, fingerprint: "off-fp", closeVersion: 1, at: new Date() }));
    assert.equal(noDual, null);
    assert.equal(await prisma.accountingPeriod.count({ where: { tenantId, ledgerId: clinicId, localStart: "2027-01-11" } }), 0);
    await resetRollout();
    assert.ok(before >= 0);
  });

  // ------------------------------------------------------------------------------------------------------------ A-1
  it("A-1 ENFORCE refuses post and amend in HARD_CLOSED, RECLOSED, UNDER_REVIEW, REOPEN_REQUESTED (right code, no row changed); OPEN still works with history", async () => {
    await resetRollout();
    await enforce();
    const cases: Array<{ state: string; day: string; code: string }> = [
      { state: "HARD_CLOSED", day: "2027-01-01", code: "POSTING_PERIOD_CLOSED" },
      { state: "RECLOSED", day: "2027-01-02", code: "POSTING_PERIOD_CLOSED" },
      { state: "UNDER_REVIEW", day: "2027-01-03", code: "PERIOD_UNDER_REVIEW" },
      { state: "REOPEN_REQUESTED", day: "2027-01-04", code: "POSTING_PERIOD_CLOSED" },
    ];
    for (const c of cases) {
      const p = await daily(c.day, c.state);
      const revId = await directRevenue(c.day, 100);
      const countBefore = await prisma.revenueEntry.count({ where: { tenantId, clinicId, postedAt: { gte: localAt(c.day, 0), lt: DateTime.fromISO(c.day, { zone: TZ }).plus({ days: 1 }).toJSDate() } } });
      await assert.rejects(
        () => prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, category: "SERVICE", grossAmount: 25, taxAmount: 0, netAmount: 25, currency: "EGP", postedAt: localAt(c.day, 14), actorUserId: finance.userId, actorRole: UserRole.FINANCE_OFFICER })),
        (e: unknown) => e instanceof PeriodPostingRefusedException && e.code === c.code && (e.getResponse() as { code?: string }).code === c.code,
      );
      assert.equal(await prisma.revenueEntry.count({ where: { tenantId, clinicId, postedAt: { gte: localAt(c.day, 0), lt: DateTime.fromISO(c.day, { zone: TZ }).plus({ days: 1 }).toJSDate() } } }), countBefore);
      await assert.rejects(
        () => prisma.$transaction((tx) => reducePostedRevenueNet(tx, tenantId, revId, 80)),
        (e: unknown) => e instanceof PeriodPostingRefusedException && e.code === c.code,
      );
      const row = await prisma.revenueEntry.findUniqueOrThrow({ where: { id: revId } });
      assert.equal(Number(row.netAmount), 100, "entry unchanged after refused amend");
      assert.equal(await prisma.revenueAmendmentHistory.count({ where: { tenantId, revenueEntryId: revId } }), 0, "no history row for refused amend");
      await assert.rejects(
        () => prisma.$transaction((tx) => voidPostedRevenues(tx, tenantId, { id: revId })),
        (e: unknown) => e instanceof PeriodPostingRefusedException && e.code === c.code,
      );
      assert.equal((await prisma.revenueEntry.findUniqueOrThrow({ where: { id: revId } })).status, RevenueStatus.POSTED);
      const refusal = await prisma.periodTransition.findFirstOrThrow({ where: { tenantId, periodId: p.id, decision: "REFUSED", writeSite: "revenue.post" }, orderBy: { seq: "desc" } });
      assert.deepEqual([refusal.code, refusal.mode, refusal.actorId, refusal.actorRole], [c.code, "ENFORCE", finance.userId, "FINANCE_MANAGER"]);
      assert.ok(refusal.hashPrev.length === 64 && refusal.hash.length === 64);
    }
    // OPEN period: the same post and amend work and write the amendment history chain
    const openDay = "2027-01-05";
    await daily(openDay, "OPEN");
    const posted = await prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, category: "SERVICE", grossAmount: 90, taxAmount: 0, netAmount: 90, currency: "EGP", postedAt: localAt(openDay, 12), actorUserId: finance.userId, actorRole: UserRole.FINANCE_OFFICER }));
    await prisma.$transaction((tx) => reducePostedRevenueNet(tx, tenantId, posted.revenueEntryId, 80));
    await prisma.$transaction((tx) => reducePostedRevenueNet(tx, tenantId, posted.revenueEntryId, 70));
    const history = await prisma.revenueAmendmentHistory.findMany({ where: { tenantId, revenueEntryId: posted.revenueEntryId }, orderBy: { amendedAt: "asc" } });
    assert.equal(history.length, 2);
    assert.deepEqual([(history[0].beforeJson as { netAmount: string }).netAmount, (history[0].afterJson as { netAmount: string }).netAmount, (history[1].beforeJson as { netAmount: string }).netAmount, (history[1].afterJson as { netAmount: string }).netAmount], ["90.00", "80.00", "80.00", "70.00"]);
    assert.equal(Number((await prisma.revenueEntry.findUniqueOrThrow({ where: { id: posted.revenueEntryId } })).netAmount), 70);
  });

  it("A-1 expenses: create and update dated in a HARD_CLOSED period are refused; admin explorer delete refused; OPEN expense update records actor and reason", async () => {
    await resetRollout();
    await enforce();
    const expenses = new ExpensesService(svc, { put: async () => undefined, deleteObject: async () => undefined } as never, {} as never);
    const closedDay = "2027-01-07";
    const closedPeriod = await daily(closedDay, "HARD_CLOSED");
    const createBody = { clinicId, category: "UTILITIES", vendorName: "Syn", amount: 50, currency: "EGP", incurredAt: localAt(closedDay, 10).toISOString(), status: ExpenseStatus.PENDING };
    await assert.rejects(() => expenses.create(tenantId, createBody as never, groupAdmin), code("POSTING_PERIOD_CLOSED"));
    const exp = await prisma.expense.create({ data: { tenantId, clinicId, category: "UTILITIES", amount: 50, currency: "EGP", incurredAt: localAt(closedDay, 10), status: ExpenseStatus.PENDING } });
    await assert.rejects(() => expenses.update(tenantId, exp.id, { amount: 75 } as never, groupAdmin), code("POSTING_PERIOD_CLOSED"));
    assert.equal(Number((await prisma.expense.findUniqueOrThrow({ where: { id: exp.id } })).amount), 50);
    assert.ok(await prisma.periodTransition.count({ where: { tenantId, periodId: closedPeriod.id, decision: "REFUSED", writeSite: "expense.create" } }) >= 1);
    assert.ok(await prisma.periodTransition.count({ where: { tenantId, periodId: closedPeriod.id, decision: "REFUSED", writeSite: "expense.update" } }) >= 1);

    // admin data explorer hard delete of a revenue row: refused when locked (ENFORCE), never deletes
    const explorer = new AdminDataExplorerService(svc, { put: async () => undefined, deleteObject: async () => undefined } as never);
    const revClosed = await directRevenue(closedDay, 60);
    await assert.rejects(
      () => explorer.remove(groupAdmin, "revenue_entries", revClosed),
      (e: unknown) => e instanceof PeriodPostingRefusedException && (e.code === "ENTRY_DELETE_NOT_ALLOWED" || e.code === "POSTING_PERIOD_CLOSED") && (e.getResponse() as { code?: string }).code === e.code,
    );
    assert.ok(await prisma.revenueEntry.findUnique({ where: { id: revClosed } }), "row must still exist after a refused admin delete");
    // SHADOW: the admin delete is allowed and recorded as WOULD_REFUSE
    await accounting.savePolicy(tenantId, clinicId, { guardMode: "SHADOW" });
    await explorer.remove(groupAdmin, "revenue_entries", revClosed);
    assert.equal(await prisma.revenueEntry.findUnique({ where: { id: revClosed } }), null);
    assert.ok(await prisma.periodTransition.count({ where: { tenantId, periodId: closedPeriod.id, decision: "WOULD_REFUSE", writeSite: "admin.revenue.delete" } }) >= 1);

    // OPEN period: admin explorer expense patch works under ENFORCE and records actor + reason
    await resetRollout();
    await enforce();
    const openDay = "2027-01-08";
    await daily(openDay, "OPEN");
    const openExp = await prisma.expense.create({ data: { tenantId, clinicId, category: "UTILITIES", amount: 20, currency: "EGP", incurredAt: localAt(openDay, 10), status: ExpenseStatus.PENDING } });
    const patched = await explorer.patch(groupAdmin, "expenses", openExp.id, { amount: 30, reason: "corrected invoice 42" });
    assert.equal(Number((patched as { amount: unknown }).amount ?? 30), 30);
    const auditRow = await prisma.auditLog.findFirst({ where: { tenantId, action: "ADMIN_DATA_EXPLORER_MONEY_WRITE", resourceId: openExp.id } });
    assert.ok(auditRow);
    assert.equal(auditRow!.actorId, groupAdmin.userId);
    assert.equal((auditRow!.metadata as { reason?: string }).reason, "corrected invoice 42");
    // every reviewed write site is wired to the one guard: a direct guard call with the site ids refuses in a locked period
    for (const [site, intent] of [["payment.create", "POST"], ["payment.split.create", "POST"], ["refund.create", "POST"], ["refund.complete", "AMEND"], ["refund.decide", "AMEND"], ["revenue.void", "AMEND"], ["revenue.visit_fee.transfer", "AMEND"]] as const) {
      await assert.rejects(
        () => prisma.$transaction((tx) => assertPostingAllowed(tx as unknown as PeriodGuardDb, { tenantId, ledgerId: clinicId, occurredAt: localAt(closedDay, 12), intent, writeSite: site, actorUserId: finance.userId, actorRole: UserRole.FINANCE_OFFICER })),
        (e: unknown) => e instanceof PeriodPostingRefusedException && e.code === "POSTING_PERIOD_CLOSED",
        site,
      );
    }
  });

  // ------------------------------------------------------------------------------------------------------------ A-8
  it("A-8 multi-tenant isolation and support never writes", async () => {
    await resetRollout();
    await enforce();
    const day = "2027-01-09";
    const periodA = await prisma.accountingPeriod.findFirstOrThrow({ where: { tenantId, ledgerId: clinicId, kind: "DAILY_OPERATIONAL", localStart: "2027-01-01" } });
    assert.equal(await accounting.getPeriod(tenantB, clinicB, periodA.id), null);
    assert.equal(await accounting.getPeriod(tenantId, clinicId, periodA.id) !== null, true);
    const cross = await accounting.transition({ tenantId: tenantB, ledgerId: clinicB, periodId: periodA.id, event: "SOFT_CLOSE", expectedVersion: 1, idempotencyKey: key("cross"), actor: { id: "system-b", role: "SYSTEM" } });
    assert.equal(cross.ok, false);
    assert.equal((cross as { code: string }).code, "PERIOD_NOT_FOUND");
    assert.equal((await accounting.listPeriods(tenantB, clinicB)).length, 0);
    assert.equal(await prisma.periodTransition.count({ where: { tenantId: tenantB, periodId: periodA.id } }), 0);
    // another tenant's closed period does not lock this tenant's same day
    const allowB = await prisma.$transaction((tx) => assertPostingAllowed(tx as unknown as PeriodGuardDb, { tenantId: tenantB, ledgerId: clinicB, occurredAt: localAt("2027-01-01", 12), intent: "POST", writeSite: "revenue.post", actorUserId: null, systemJob: "tenant-b" }));
    assert.equal(allowB.allow, true);
    // support role never writes (fail closed)
    await daily(day, "OPEN");
    await assert.rejects(
      () => prisma.$transaction((tx) => assertPostingAllowed(tx as unknown as PeriodGuardDb, { tenantId, ledgerId: clinicId, occurredAt: localAt(day, 12), intent: "POST", writeSite: "support.test", actor: { id: "kiorly-support-1", role: "SUPPORT" } })),
      (e: unknown) => e instanceof PeriodPostingRefusedException && e.code === "ACTOR_NOT_AUTHORISED",
    );
    // support refusal audited with actor/role, never a write
    const refusal = await prisma.periodTransition.findFirstOrThrow({ where: { tenantId, writeSite: "support.test" }, orderBy: { seq: "desc" } });
    assert.deepEqual([refusal.actorRole, refusal.decision, refusal.code], ["SUPPORT", "REFUSED", "ACTOR_NOT_AUTHORISED"]);
  });

  // ------------------------------------------------------------------------------------------------------------ A-10 / A-11
  it("A-10 every transition and refusal has an actor, role, reason, version, previous hash and hash; the engines chain verifies; a missing/tampered row fails", async () => {
    await resetRollout();
    await enforce();
    const day = "2027-01-20";
    const p = await daily(day, "OPEN");
    const t0 = Date.parse("2027-01-20T18:00:00Z");
    const first = await accounting.transition({ tenantId, ledgerId: clinicId, periodId: p.id, event: "SOFT_CLOSE", expectedVersion: 1, idempotencyKey: key("audit-close"), actor: { id: finance.userId, role: "FINANCE_MANAGER" }, nowMs: t0 });
    assert.equal(first.ok, true);
    assert.equal((first as { toState: string }).toState, "SOFT_CLOSED");
    // refusal: accountant cannot revert a soft close (finance manager only)
    const refused = await accounting.transition({ tenantId, ledgerId: clinicId, periodId: p.id, event: "REVERT_SOFT_CLOSE", expectedVersion: 2, idempotencyKey: key("audit-revert"), actor: { id: "acct-1", role: "ACCOUNTANT" }, reason: "no", nowMs: t0 + 1000 });
    assert.deepEqual([refused.ok, (refused as { code: string }).code], [false, "ACTOR_NOT_AUTHORISED"]);
    const { rows, mapped, v } = await chainOk();
    assert.ok(rows.length >= 2);
    const allowed = rows.find((r) => r.id === (first as { transitionId: string }).transitionId)!;
    assert.deepEqual([allowed.event, allowed.decision, allowed.fromState, allowed.toState, allowed.version, allowed.actorId, allowed.actorRole], ["SOFT_CLOSE", "ALLOWED", "OPEN", "SOFT_CLOSED", 2, finance.userId, "FINANCE_MANAGER"]);
    const idx = rows.findIndex((r) => r.id === allowed.id);
    assert.equal(allowed.hashPrev, idx === 0 ? auditChain.GENESIS : rows[idx - 1].hash, "hashPrev is the previous row of the ledger chain (or GENESIS for the first)");
    const ref = rows.find((r) => r.decision === "REFUSED" && r.event === "REVERT_SOFT_CLOSE")!;
    assert.deepEqual([ref.code, ref.actorId, ref.actorRole, ref.version, ref.reason], ["ACTOR_NOT_AUTHORISED", "acct-1", "ACCOUNTANT", 2, "ACTOR_NOT_AUTHORISED"]);
    assert.equal(ref.hashPrev, rows[rows.findIndex((r) => r.id === ref.id) - 1].hash);
    assert.equal(v.count, rows.length);
    // tamper / missing row fail verification
    const tampered = mapped.map((r, i) => (i === 1 ? { ...r, reason: "rewritten" } : r));
    assert.equal(verifyTransitionChain(tampered).reason, "HASH_MISMATCH");
    assert.equal(verifyTransitionChain([mapped[0], ...mapped.slice(2)]).reason, "SEQ_GAP");
    // outbox state_changed event has contract name + envelope data
    const ev = await prisma.outboxEvent.findFirstOrThrow({ where: { tenantId, type: "accounting.period.state_changed.v1", aggregateId: p.id }, orderBy: { createdAt: "desc" } });
    const payload = ev.payload as Record<string, unknown>;
    assert.deepEqual([ev.aggregateType, ev.target, payload.eventVersion, payload.sourceProduct, payload.toState, payload.transitionEvent, payload.version, payload.actorRole], ["AccountingPeriod", "KIORLY", 1, "clinic", "SOFT_CLOSED", "SOFT_CLOSE", 2, "FINANCE_MANAGER"]);
    assert.ok(typeof payload.correlationId === "string" && typeof payload.changedAt === "string");
  });

  it("A-11 append-only triggers refuse UPDATE and DELETE on PeriodTransition, PeriodCloseRun, PeriodClosedFigures and RevenueAmendmentHistory", async () => {
    const { rows } = await chainOk();
    const tr = rows[0];
    await assert.rejects(() => prisma.periodTransition.update({ where: { id: tr.id }, data: { reason: "x" } }), /APPEND_ONLY|append-only/i);
    await assert.rejects(() => prisma.periodTransition.delete({ where: { id: tr.id } }), /APPEND_ONLY|append-only/i);
    // PeriodCloseRun: from the A-9 readiness test run below/above; create one if needed via readiness of latest period
    let run = await prisma.periodCloseRun.findFirst({ where: { tenantId } });
    if (!run) {
      const month = await prisma.accountingPeriod.findFirst({ where: { tenantId, kind: "MONTH" } });
      if (!month) await monthly("2027-05-01", "2027-06-01", "OPEN", "TRIG-M");
      const m = await prisma.accountingPeriod.findFirstOrThrow({ where: { tenantId, kind: "MONTH" } });
      await accounting.evaluateReadiness({ tenantId, ledgerId: clinicId, periodId: m.id, actor: { id: finance.userId, role: "FINANCE_MANAGER" }, nowMs: Date.parse("2027-05-15T10:00:00Z") });
      run = await prisma.periodCloseRun.findFirst({ where: { tenantId } });
    }
    assert.ok(run);
    await assert.rejects(() => prisma.periodCloseRun.update({ where: { id: run!.id }, data: { canFinalise: true } }), /APPEND_ONLY|append-only/i);
    await assert.rejects(() => prisma.periodCloseRun.delete({ where: { id: run!.id } }), /APPEND_ONLY|append-only/i);
    const fig = await prisma.periodClosedFigures.create({ data: { tenantId, ledgerId: clinicId, periodId: `trigger-${stamp}`, closeVersion: 1, fingerprint: "f", figuresJson: {}, createdAt: new Date() } });
    await assert.rejects(() => prisma.periodClosedFigures.update({ where: { id: fig.id }, data: { fingerprint: "g" } }), /APPEND_ONLY|append-only/i);
    await assert.rejects(() => prisma.periodClosedFigures.delete({ where: { id: fig.id } }), /APPEND_ONLY|append-only/i);
    const revId = await directRevenue("2027-01-22", 40);
    const h = await prisma.revenueAmendmentHistory.create({ data: { tenantId, clinicId, revenueEntryId: revId, kind: "REDUCE_NET", beforeJson: { netAmount: "40.00" }, afterJson: { netAmount: "30.00" }, reasonCode: "REDUCE_NET", revenuePostedAt: localAt("2027-01-22", 12) } });
    await assert.rejects(() => prisma.revenueAmendmentHistory.update({ where: { id: h.id }, data: { reasonCode: "X" } }), /APPEND_ONLY|append-only/i);
    await assert.rejects(() => prisma.revenueAmendmentHistory.delete({ where: { id: h.id } }), /APPEND_ONLY|append-only/i);
  });

  // ------------------------------------------------------------------------------------------------------------ A-15
  it("A-15 idempotency and optimistic version: replay returns the first result; same key different request is IDEMPOTENCY_KEY_REUSED; expectedVersion mismatch is VERSION_CONFLICT", async () => {
    await resetRollout();
    const day = "2027-01-21";
    const p = await daily(day, "OPEN");
    const k = key("idem");
    const first = await accounting.transition({ tenantId, ledgerId: clinicId, periodId: p.id, event: "SOFT_CLOSE", expectedVersion: 1, idempotencyKey: k, actor: { id: finance.userId, role: "FINANCE_MANAGER" } });
    assert.equal(first.ok, true);
    const replay = await accounting.transition({ tenantId, ledgerId: clinicId, periodId: p.id, event: "SOFT_CLOSE", expectedVersion: 1, idempotencyKey: k, actor: { id: finance.userId, role: "FINANCE_MANAGER" } });
    assert.equal(replay.ok, true);
    assert.equal((replay as { idempotentReplay: boolean }).idempotentReplay, true);
    assert.equal((replay as { version: number; toState: string }).version, 2);
    assert.equal((replay as { toState: string }).toState, "SOFT_CLOSED");
    assert.equal((replay as { transitionRowId: string }).transitionRowId, (first as { transitionRowId: string }).transitionRowId);
    assert.equal(await prisma.periodTransition.count({ where: { tenantId, periodId: p.id, idempotencyKey: k, decision: "ALLOWED" } }), 1);
    const reused = await accounting.transition({ tenantId, ledgerId: clinicId, periodId: p.id, event: "SOFT_CLOSE", expectedVersion: 2, idempotencyKey: k, actor: { id: finance.userId, role: "FINANCE_MANAGER" } });
    assert.deepEqual([reused.ok, (reused as { code: string }).code], [false, "IDEMPOTENCY_KEY_REUSED"]);
    assert.ok(await prisma.periodTransition.count({ where: { tenantId, periodId: p.id, idempotencyKey: k, decision: "REFUSED", code: "IDEMPOTENCY_KEY_REUSED" } }) === 1);

    const day2 = "2027-01-23";
    const p2 = await daily(day2, "OPEN");
    const k2 = key("version");
    const stale = await accounting.transition({ tenantId, ledgerId: clinicId, periodId: p2.id, event: "SOFT_CLOSE", expectedVersion: 99, idempotencyKey: k2, actor: { id: finance.userId, role: "FINANCE_MANAGER" } });
    assert.deepEqual([stale.ok, (stale as { code: string }).code], [false, "VERSION_CONFLICT"]);
    assert.ok(await prisma.periodTransition.count({ where: { tenantId, periodId: p2.id, decision: "REFUSED", code: "VERSION_CONFLICT" } }) === 1);
    // a refusal does not consume the key: the corrected retry with the same key succeeds once
    const retry = await accounting.transition({ tenantId, ledgerId: clinicId, periodId: p2.id, event: "SOFT_CLOSE", expectedVersion: 1, idempotencyKey: k2, actor: { id: finance.userId, role: "FINANCE_MANAGER" } });
    assert.equal(retry.ok, true);
    await chainOk();
  });

  // ------------------------------------------------------------------------------------------------------------ A-5
  it("A-5 parallel posts racing the daily close: each post is either inside the closed fingerprint or refused, never missing from it; double close idempotent", async () => {
    await resetRollout();
    await enforce();
    const flags = { isEnabled: async (_t: string, k: string) => k === OPS_DEPTH_FLAG } as unknown as FeatureFlagsService;
    const audit = { recordEvent: async () => undefined } as unknown as AuditService;
    const closeSvc = new OpsDepthDailyCloseService(svc, flags, audit, undefined, accounting);
    const now = DateTime.now().setZone(TZ);
    const day = now.minus({ days: 2 }).toFormat("yyyy-MM-dd");
    const atClose = now.toJSDate();
    const posts = [1, 2, 3, 4, 5, 6].map((i) =>
      prisma.$transaction((tx) => postRevenue(tx, { tenantId, clinicId, category: "SERVICE", description: `race-${i}`, grossAmount: 10 * i, taxAmount: 0, netAmount: 10 * i, currency: "EGP", postedAt: localAt(day, 9 + i) })),
    );
    const closing = closeSvc.close(finance, clinicId, day, undefined, atClose);
    const results = await Promise.allSettled([...posts, closing]);
    const postResults = results.slice(0, posts.length);
    const closeResult = results[posts.length];
    assert.equal(closeResult.status, "fulfilled", `close failed: ${closeResult.status === "rejected" ? String(closeResult.reason) : ""}`);
    const refusedPosts = postResults.filter((r) => r.status === "rejected" && r.reason instanceof PeriodPostingRefusedException);
    const weird = postResults.filter((r) => r.status === "rejected" && !(r.reason instanceof PeriodPostingRefusedException));
    assert.equal(weird.length, 0, "any failed post must be a typed period refusal");
    const succeededPosts = postResults.filter((r) => r.status === "fulfilled").length;
    const ledgerRows = await prisma.revenueEntry.count({ where: { tenantId, clinicId, postedAt: { gte: localAt(day, 0), lt: DateTime.fromISO(day, { zone: TZ }).plus({ days: 1 }).toJSDate() } } });
    assert.equal(succeededPosts, ledgerRows, "every committed post is a real ledger row");
    // The stored fingerprint is the close's own; a repeat close with the same figures is idempotent only if no post slipped past the lock.
    const closed = await prisma.opsDailyClose.findUniqueOrThrow({ where: { tenantId_clinicId_day: { tenantId, clinicId, day } } });
    const period = await prisma.accountingPeriod.findFirstOrThrow({ where: { tenantId, ledgerId: clinicId, kind: "DAILY_OPERATIONAL", localStart: day } });
    assert.equal(period.state, "SOFT_CLOSED");
    const figures = await prisma.periodClosedFigures.findFirstOrThrow({ where: { tenantId, periodId: period.id }, orderBy: { closeVersion: "desc" } });
    assert.equal(figures.fingerprint, closed.fingerprint);
    assert.equal(figures.closeVersion, closed.version);
    const again = await closeSvc.close(finance, clinicId, day, undefined, atClose);
    assert.equal(again.idempotent, true, "no post committed after the close (it would have changed the figures and made the repeat non-idempotent)");
    // If any post was ordered after the close it is refused and recorded with the period lock serialising it.
    if (refusedPosts.length > 0) {
      const refusals = await prisma.periodTransition.findMany({ where: { tenantId, periodId: period.id, decision: "REFUSED", event: "POST" } });
      assert.ok(refusals.length >= refusedPosts.length);
      assert.ok(refusals.every((r) => r.code === "SOFT_CLOSED_FINANCE_ONLY" || r.code === "POSTING_PERIOD_CLOSED" || r.code === "ACTOR_NOT_AUTHORISED"));
    }
    assert.ok(await prisma.periodTransition.count({ where: { tenantId, periodId: period.id, event: "SOFT_CLOSE", decision: "ALLOWED", mode: null } }) === 1);
    await chainOk();
  });

  // ------------------------------------------------------------------------------------------------------------ A-2
  it("A-2 a correction of a locked entry posts a referencing open-period adjustment, is idempotent, and leaves the closed fingerprint unchanged", async () => {
    await resetRollout();
    const on = new Set<string>([PERIOD_ADJUSTMENT_FLAG]);
    const flags = { isEnabled: async (_t: string, k: string) => on.has(k) } as unknown as FeatureFlagsService;
    const audit = { recordEvent: async () => undefined } as unknown as AuditService;
    const adjustments = new OpsDepthPeriodAdjustmentService(svc, flags, audit, accounting);
    const now = DateTime.now().setZone(TZ);
    const today = now.toFormat("yyyy-MM-dd");
    const originalDay = now.minus({ days: 3 }).toFormat("yyyy-MM-dd");
    const revId = await directRevenue(originalDay, 200);
    const origPeriod = await daily(originalDay, "HARD_CLOSED", 2);
    const closed = await prisma.opsDailyClose.create({ data: { tenantId, clinicId, day: originalDay, version: 2, fingerprint: "fp-original-closed", closedBy: finance.userId, history: [{ version: 1 }, { version: 2 }] } });
    const body = { clinicId, originalDay, originalRef: { type: "REVENUE_ENTRY" as const, id: revId }, amount: -50, currency: "EGP", kind: "CORRECTION", reason: "wrong fee", postingDay: today };
    const k = key("adj");
    const posted = await adjustments.post(finance, body, k);
    assert.equal(posted.idempotentReplay, false);
    assert.deepEqual([posted.postedDay, posted.originalDay, posted.amountMinor], [today, originalDay, -5000]);
    const link = await prisma.periodAdjustmentLink.findUniqueOrThrow({ where: { tenantId_adjustmentId: { tenantId, adjustmentId: posted.id } } });
    assert.equal(link.originalPeriodId, origPeriod.id);
    assert.ok(link.postedPeriodId);
    const postedPeriod = await prisma.accountingPeriod.findUniqueOrThrow({ where: { id: link.postedPeriodId! } });
    assert.deepEqual([postedPeriod.localStart, postedPeriod.ledgerId], [today, clinicId]);
    const ev = await prisma.outboxEvent.findFirstOrThrow({ where: { tenantId, type: "accounting.adjustment.posted.v1" } });
    const data = ev.payload as Record<string, unknown>;
    assert.deepEqual([data.adjustmentId, data.adjustmentKind, data.originalPeriodId, data.postedPeriodId, data.currency, data.signedMinor], [posted.id, "CORRECTION", origPeriod.id, link.postedPeriodId, "EGP", -5000]);
    assert.ok(!("patientId" in data) && !("reason" in data));
    // closed fingerprint, record and original row unchanged
    const closedAfter = await prisma.opsDailyClose.findUniqueOrThrow({ where: { id: closed.id } });
    assert.deepEqual([closedAfter.version, closedAfter.fingerprint, closedAfter.updatedAt.getTime()], [closed.version, closed.fingerprint, closed.updatedAt.getTime()]);
    assert.equal(Number((await prisma.revenueEntry.findUniqueOrThrow({ where: { id: revId } })).netAmount), 200);
    // replay returns the first entry and writes no second link/event/adjustment
    const replay = await adjustments.post(finance, body, k);
    assert.equal(replay.id, posted.id);
    assert.equal(replay.idempotentReplay, true);
    assert.equal(await prisma.financialPeriodAdjustment.count({ where: { tenantId } }), 1);
    assert.equal(await prisma.periodAdjustmentLink.count({ where: { tenantId } }), 1);
    assert.equal(await prisma.outboxEvent.count({ where: { tenantId, type: "accounting.adjustment.posted.v1" } }), 1);
    // same key with a different body is refused; cap and currency rules hold
    await assert.rejects(() => adjustments.post(finance, { ...body, amount: -10 }, k), code("IDEMPOTENCY_KEY_REUSED"));
    await assert.rejects(() => adjustments.post(finance, { ...body, amount: -160 }, key("adj")), code("ADJUSTMENT_EXCEEDS_ORIGINAL"));
    await assert.rejects(() => adjustments.post(finance, { ...body, currency: "AED" }, key("adj")), code("CURRENCY_MISMATCH"));
  });

  // ------------------------------------------------------------------------------------------------------------ A-9
  it("A-9 readiness facts come from product data; a late-arriving entry changes a child fingerprint and blocks; unreported checks are NOT_EVALUATED and block", async () => {
    await resetRollout();
    const flags = { isEnabled: async (_t: string, k: string) => k === OPS_DEPTH_FLAG } as unknown as FeatureFlagsService;
    const audit = { recordEvent: async () => undefined } as unknown as AuditService;
    const closeSvc = new OpsDepthDailyCloseService(svc, flags, audit, undefined, accounting);
    const month = await monthly("2027-03-01", "2027-04-01", "OPEN", "TEST-M1");
    const prior = await monthly("2027-02-01", "2027-03-01", "OPEN", "TEST-M0");
    const nowMs = DateTime.fromISO("2027-03-15T10:00:00", { zone: TZ }).toMillis();
    const childDay = "2027-03-10";
    // close a child day through OpsDailyClose (dual-write stores the frozen daily fingerprint)
    await directRevenue(childDay, 100, "EGP", clinicId, tenantId, 12);
    const closedChild = await closeSvc.close(finance, clinicId, childDay, undefined, localAt("2027-03-10", 20));
    assert.equal(closedChild.ok, true);
    const childPeriod = await prisma.accountingPeriod.findFirstOrThrow({ where: { tenantId, ledgerId: clinicId, kind: "DAILY_OPERATIONAL", localStart: childDay } });
    assert.equal(childPeriod.state, "SOFT_CLOSED");

    const first = await accounting.evaluateReadiness({ tenantId, ledgerId: clinicId, periodId: month.id, actor: { id: finance.userId, role: "FINANCE_MANAGER" }, nowMs });
    assert.equal(first.ok, true);
    const r1 = (first as { report: accountingPeriod.ReadinessReport }).report;
    assert.equal(r1.canFinalise, false);
    assert.equal(r1.reason, "NOT_EVALUATED");
    assert.ok(r1.notEvaluated.includes("UNRECONCILED_PAYMENTS"));
    assert.ok(r1.notEvaluated.includes("AMEND_WITHOUT_HISTORY"));
    assert.ok(r1.notEvaluated.includes("INVENTORY_MISMATCH") === false, "Clinic marks INVENTORY_MISMATCH notApplicable (no stock ledger)");
    // reported checks present from product data; prior month OPEN blocks, child SOFT_CLOSED does not, no drift yet
    assert.equal(r1.results.find((r) => r.check === "PRIOR_PERIOD_NOT_LOCKED")!.count, 1);
    assert.equal(r1.results.find((r) => r.check === "CHILD_PERIODS_NOT_CLOSED")!.count, 0);
    assert.equal(r1.results.find((r) => r.check === "REVENUE_RECONCILIATION")!.count, 0);
    assert.equal(r1.blockers.some((b) => b.check === "PRIOR_PERIOD_NOT_LOCKED"), true);
    // lock the prior period: that blocker disappears
    await prisma.accountingPeriod.update({ where: { id: prior.id }, data: { state: "HARD_CLOSED" } });
    // late-arriving row dated in the closed child day (bypassing the guard) => drift detected by recomputing the fingerprint
    await directRevenue(childDay, 55, "EGP", clinicId, tenantId, 18);
    // product-data discrepancies: PENDING_APPROVAL refund, PENDING expense, mixed-currency revenue
    await prisma.billingRefund.create({ data: { tenantId, clinicId, patientId, amount: new Prisma.Decimal("5.00"), currency: "EGP", method: PaymentMethod.CASH, reason: "syn", status: "PENDING_APPROVAL", requestedByUserId: finance.userId, createdAt: localAt("2027-03-11", 10) } });
    await prisma.expense.create({ data: { tenantId, clinicId, category: "UTILITIES", amount: new Prisma.Decimal("10.00"), currency: "EGP", incurredAt: localAt("2027-03-11", 11), status: ExpenseStatus.PENDING } });
    await directRevenue("2027-03-12", 20, "USD", clinicId, tenantId, 12);
    const second = await accounting.evaluateReadiness({ tenantId, ledgerId: clinicId, periodId: month.id, actor: { id: finance.userId, role: "FINANCE_MANAGER" }, nowMs: nowMs + 1000 });
    const r2 = (second as { report: accountingPeriod.ReadinessReport }).report;
    const byCheck = new Map(r2.results.map((r) => [r.check, r]));
    assert.equal(byCheck.get("PRIOR_PERIOD_NOT_LOCKED")!.count, 0);
    assert.equal(byCheck.get("REVENUE_RECONCILIATION")!.count, 1);
    assert.equal(byCheck.get("UNRESOLVED_REFUNDS")!.count, 1);
    assert.equal(byCheck.get("UNRESOLVED_REFUNDS")!.valueMinor, 500);
    assert.equal(byCheck.get("EXPENSE_RECONCILIATION")!.count, 1);
    assert.equal(byCheck.get("MIXED_CURRENCY")!.count, 1);
    // empty materiality => the small expense is material; ALWAYS checks block regardless
    assert.equal(byCheck.get("EXPENSE_RECONCILIATION")!.material, true);
    assert.equal(byCheck.get("REVENUE_RECONCILIATION")!.blocks, true);
    assert.equal(byCheck.get("UNRESOLVED_REFUNDS")!.blocks, true);
    assert.equal(byCheck.get("MIXED_CURRENCY")!.blocks, true);
    assert.equal(r2.canFinalise, false);
    assert.notEqual(r2.inputFingerprint, r1.inputFingerprint);
    // both runs are stored append-only with their fingerprints
    const runs = await prisma.periodCloseRun.findMany({ where: { tenantId, periodId: month.id }, orderBy: { createdAt: "asc" } });
    assert.ok(runs.length >= 2);
    assert.ok(runs.some((r) => r.inputFingerprint === r1.inputFingerprint));
    assert.ok(runs.some((r) => r.inputFingerprint === r2.inputFingerprint));
  });

  // ------------------------------------------------------------------------------------------------------------ A-17 country policy gate
  it("A-17 country policy registry starts EMPTY and UNVALIDATED; entering a value without evidence is refused; rules stay INACTIVE until validated and in force; reports stay NON_STATUTORY", async () => {
    const country = new CountryAccountingPolicyService(svc);
    const cc = "TEST_COUNTRY"; // obviously synthetic fixture, never a real country code
    const empty = await country.ensureEmpty(tenantId, cc);
    for (const p of accountingPeriod.COUNTRY_PARAMETERS) {
      assert.deepEqual([empty.parameters[p].value, empty.parameters[p].status], [null, "UNVALIDATED"], p);
    }
    assert.equal(await country.isRuleActive(tenantId, cc, "ROUNDING_RULE", "2027-03-15"), false);
    assert.equal(await country.reportLabel(tenantId, cc, ["ROUNDING_RULE"], "2027-03-15"), "NON_STATUTORY");
    // a validated value without an evidence reference is refused and nothing is stored
    const refused = await country.saveEntry(tenantId, cc, "ROUNDING_RULE", { value: "synthetic-test-value", status: "VALIDATED", validatedBy: "synthetic-accountant", evidenceRef: null, validFrom: "2027-01-01" });
    assert.deepEqual([refused.ok, refused.ok ? null : refused.code], [false, "EVIDENCE_REFERENCE_REQUIRED"]);
    const afterRefusal = await country.get(tenantId, cc);
    assert.deepEqual([afterRefusal.parameters.ROUNDING_RULE.value, afterRefusal.parameters.ROUNDING_RULE.status], [null, "UNVALIDATED"]);
    // a future-dated validated entry with evidence is stored but its rule is not active yet
    const saved = await country.saveEntry(tenantId, cc, "ROUNDING_RULE", { value: "synthetic-test-value", status: "VALIDATED", validatedBy: "synthetic-accountant", evidenceRef: "TEST-EVIDENCE-1", validFrom: "2027-06-01" });
    assert.equal(saved.ok, true);
    assert.equal(await country.isRuleActive(tenantId, cc, "ROUNDING_RULE", "2027-03-15"), false);
    assert.equal(await country.reportLabel(tenantId, cc, ["ROUNDING_RULE"], "2027-03-15"), "NON_STATUTORY");
    assert.equal(await country.isRuleActive(tenantId, cc, "ROUNDING_RULE", "2027-06-02"), true);
    assert.equal(await country.reportLabel(tenantId, cc, ["ROUNDING_RULE"], "2027-06-02"), "STATUTORY");
    // a parameter that was never entered stays inactive and keeps any report that relies on it non-statutory
    assert.equal(await country.isRuleActive(tenantId, cc, "RETENTION_PERIOD", "2027-06-02"), false);
    assert.equal(await country.reportLabel(tenantId, cc, ["ROUNDING_RULE", "RETENTION_PERIOD"], "2027-06-02"), "NON_STATUTORY");
    // an unknown parameter is refused
    const unknown = await country.saveEntry(tenantId, cc, "NOT_A_PARAMETER", { value: 1, status: "UNVALIDATED" });
    assert.deepEqual([unknown.ok, unknown.ok ? null : unknown.code], [false, "UNKNOWN_PARAMETER"]);
  });

  // ------------------------------------------------------------------------------------------------------------ outbox readiness event
  it("readiness evaluated emits accounting.period.readiness_evaluated.v1 with checks and per-currency totals only", async () => {
    const month = await prisma.accountingPeriod.findFirstOrThrow({ where: { tenantId, kind: "MONTH", label: "TEST-M1" } });
    const ev = await prisma.outboxEvent.findFirstOrThrow({ where: { tenantId, type: "accounting.period.readiness_evaluated.v1", aggregateId: month.id } });
    const data = ev.payload as { checks: unknown[]; totalsByCurrency: Array<{ currency: string; netMinor: number }>; canFinalise: boolean; inputFingerprint: string; eventVersion: number };
    assert.equal(data.eventVersion, 1);
    assert.equal(typeof data.canFinalise, "boolean");
    assert.ok(Array.isArray(data.checks) && data.checks.length > 0);
    assert.ok(Array.isArray(data.totalsByCurrency));
    for (const k of ["patientId", "entryId", "reasonText", "actorName"]) assert.ok(!(k in data));
  });
});
