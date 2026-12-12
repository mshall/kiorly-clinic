import { randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { fiActionCenter, fiActionStore, fiBriefing, fiCommandCenter, fiDetectors, fiTwin, type fiMetrics } from "@kiorly/engines";
import { AppointmentStatus, EncounterStatus, LabCriticalAckStatus, OrganizationEdition, UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { hasRole } from "../common/effective-roles";
import { PrismaService } from "../prisma/prisma.service";
import { tenantSqlFor } from "../provider-host/provider-host.service";
import { assertEvidenceExists } from "./action-evidence";
import { clinicDay, clinicDayZone } from "../scheduling/clinic-day.contract";
import { clinicFiAdapter, fiRange } from "./clinic-fi.adapter";

const DAY = 86_400_000;
export const commandCenterEnabled = (): boolean => process.env.CLINIC_COMMAND_CENTER_ENABLED !== "false";
const ALL_PERMISSIONS: fiActionCenter.Permission[] = ["fi.view", "fi.action.investigate", "fi.action.approve", "fi.action.assign", "fi.action.execute", "fi.action.verify"];
const day = (d: Date) => d.toISOString().slice(0, 10);

export type CommandCenterAction = {
  code: "CRITICAL_RESULTS_UNACKNOWLEDGED" | "VISIT_NOTES_UNSIGNED" | "CLAIM_DENIALS_OPEN" | "PREAUTHORISATIONS_PENDING" | "WAITLIST_PATIENTS_WAITING";
  severity: "P0" | "P1" | "P2";
  count: number;
  oldestAt: string | null;
  /** Web route where the item is resolved; the entry disappears when the source record changes. */
  href: string;
};
export type ViewQuery = { from?: string; to?: string; currency?: string; locale?: string };

/**
 * Clinic / Nurse surface of the shared Financial Intelligence and Business Action Center (@kiorly/engines fi-*).
 * On unless CLINIC_COMMAND_CENTER_ENABLED=false (then 404). Organisation-wide money: owner or group administrator only.
 */
@Injectable()
export class CommandCenterService {
  private readonly store: fiActionStore.ActionStore;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {
    this.store = new fiActionStore.PgActionStore(tenantSqlFor(prisma));
  }

  private viewer(tenantId: string, user: JwtUser): fiActionCenter.Actor {
    if (!commandCenterEnabled()) throw new NotFoundException();
    if (!user.isTenantOwner && !hasRole(user, UserRole.GROUP_ADMIN)) throw new ForbiddenException("Only the organisation owner or a group administrator can open the command center");
    return { id: user.userId, orgRef: tenantId, permissions: ALL_PERMISSIONS };
  }

  private async scope(tenantId: string, q: ViewQuery, now: Date): Promise<fiMetrics.FiScope> {
    const to = q.to ?? clinicDay(await clinicDayZone(this.prisma, tenantId), now).date;
    const from = q.from ?? day(new Date(Date.parse(`${to}T00:00:00Z`) - 29 * DAY));
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    if (!iso.test(from) || !iso.test(to) || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to)) || from > to) throw new BadRequestException("from and to must be dates (YYYY-MM-DD) with from <= to");
    if (Date.parse(to) - Date.parse(from) > 366 * DAY) throw new BadRequestException("The period cannot be longer than one year");
    const currency = q.currency?.toUpperCase() ?? (await this.prisma.clinic.findFirst({ where: { tenantId }, orderBy: { createdAt: "asc" }, select: { defaultCurrency: true } }))?.defaultCurrency ?? "EGP";
    if (!/^[A-Z]{3}$/.test(currency)) throw new BadRequestException("currency must be an ISO 4217 code");
    return { orgRef: tenantId, currency, from, to };
  }

  private async adapter(tenantId: string, now: Date) {
    const tenant = await this.prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { edition: true } });
    return clinicFiAdapter(this.prisma, this.store, tenant.edition === OrganizationEdition.NURSE ? "nurse" : "clinic", now);
  }

  async get(tenantId: string, user: JwtUser, q: ViewQuery = {}, now = new Date()) {
    const viewer = this.viewer(tenantId, user);
    const scope = await this.scope(tenantId, q, now);
    const [view, workQueue, services, retention] = await Promise.all([
      fiCommandCenter.buildCommandCenter(await this.adapter(tenantId, now), viewer, scope, q.locale === "ar" ? "ar" : "en"),
      this.workQueue(tenantId, now),
      this.services(tenantId, scope),
      this.retention(tenantId, now),
    ]);
    return { asOf: now.toISOString(), view, workQueue, services, retention };
  }

  /** Runs the shared detectors over the period and records each finding once. There is no scheduler yet: an authorised person triggers it. */
  async detect(tenantId: string, user: JwtUser, q: ViewQuery = {}, now = new Date()) {
    this.viewer(tenantId, user);
    const scope = await this.scope(tenantId, q, now);
    const input = await (await this.adapter(tenantId, now)).detectorInput(scope);
    const result = fiDetectors.runDetectors({ orgRef: tenantId, currency: scope.currency, asOf: scope.to }, input);
    let created = 0;
    let reopened = 0;
    for (const finding of result.findings) {
      const r = await this.store.detect(tenantId, finding, { id: randomUUID(), now: now.toISOString() });
      if (r.created) created += 1;
      if (r.reopened) reopened += 1;
    }
    const escalated = await this.store.escalateOverdue(tenantId, now.toISOString());
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "fi.detect", resource: "FiAction", resourceId: null, metadata: { created, reopened, escalated } });
    return { found: result.findings.length, created, reopened, escalated, notChecked: result.notChecked };
  }

  /**
   * V4.3 §40 — what a daily or weekly briefing would say, over complete days of the organisation's calendar, against the period before.
   * A preview only: nothing is sent. A change is stated only when both periods have a value.
   */
  async briefing(tenantId: string, user: JwtUser, q: { period?: string; locale?: string } = {}, now = new Date()) {
    this.viewer(tenantId, user);
    const period = q.period ?? "daily";
    if (period !== "daily" && period !== "weekly") throw new BadRequestException("period must be daily or weekly");
    const days = period === "daily" ? 1 : 7;
    const zone = await clinicDayZone(this.prisma, tenantId);
    const today = clinicDay(zone, now);
    const back = (n: number) => day(new Date(Date.parse(`${today.date}T00:00:00Z`) - n * DAY));
    const range = { from: back(days), to: back(1) };
    const before = { from: back(days * 2), to: back(days + 1) };
    const [current, previous, actions, appointmentsToday] = await Promise.all([
      this.get(tenantId, user, { ...range, locale: q.locale }, now),
      this.get(tenantId, user, { ...before, locale: q.locale }, now),
      this.store.list(tenantId),
      this.prisma.appointment.count({ where: { tenantId, startsAt: { gte: today.start, lt: today.end }, status: { in: [AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED] }, patient: { isSample: false } } }),
    ]);
    const earlier = new Map(previous.view.sections.howIsBusiness.map((m) => [m.id, m]));
    const figures = current.view.sections.howIsBusiness.map((m) => {
      const was = earlier.get(m.id)?.valueMinor ?? null;
      return { id: m.id, status: m.status, valueMinor: m.valueMinor, previousMinor: was, changeMinor: m.valueMinor === null || was === null ? null : m.valueMinor - was };
    });
    const byStatus: Record<string, number> = {};
    for (const a of actions) byStatus[a.status] = (byStatus[a.status] ?? 0) + 1;
    const detected = fiDetectors.runDetectors(
      { orgRef: tenantId, currency: current.view.scope.currency, asOf: range.to },
      await (await this.adapter(tenantId, now)).detectorInput(current.view.scope),
    );
    const message = fiBriefing.buildBriefing({
      cadence: period,
      locale: q.locale === "ar" ? "ar" : "en",
      scope: current.view.scope,
      metrics: current.view.sections.howIsBusiness,
      findings: detected.findings,
      actions,
    });
    return {
      message: { locale: message.locale, dir: message.dir, headline: message.headline, lines: message.lines },
      delivery: "PREVIEW_NOT_SENT" as const,
      period,
      timeZone: zone,
      ...range,
      comparedWith: before,
      currency: current.view.scope.currency,
      figures,
      priorities: [...current.workQueue].sort((a, b) => a.severity.localeCompare(b.severity)),
      actionsByStatus: byStatus,
      appointmentsToday,
    };
  }

  /**
   * V4.3 §38 — does the source data still show the problem an action was raised for? The detectors are run again over the last year of records.
   * "Not detected" says the records no longer show it; it is not proof that the action caused this or that money was recovered.
   */
  async verification(tenantId: string, user: JwtUser, id: string, now = new Date()) {
    this.viewer(tenantId, user);
    const action = await this.store.get(tenantId, id);
    if (!action) throw new NotFoundException("Action not found");
    const to = clinicDay(await clinicDayZone(this.prisma, tenantId), now).date;
    const scope = await this.scope(tenantId, { to, from: day(new Date(Date.parse(`${to}T00:00:00Z`) - 365 * DAY)), currency: action.currency ?? undefined }, now);
    const result = fiDetectors.runDetectors({ orgRef: tenantId, currency: scope.currency, asOf: scope.to }, await (await this.adapter(tenantId, now)).detectorInput(scope));
    const rule = action.ruleId as fiDetectors.RuleId;
    const outcome = result.notChecked.includes(rule) ? ("NOT_CHECKED" as const) : result.findings.some((f) => f.dedupeKey === action.dedupeKey) ? ("STILL_DETECTED" as const) : ("NOT_DETECTED" as const);
    return { actionId: id, ruleId: action.ruleId, outcome, checkedFrom: scope.from, checkedTo: scope.to, method: "DETECTOR_RERUN" as const };
  }

  /**
   * V4.3 §41 — one-period scenario on the shared simulator. Price, demand and no-show rate come from the last 30 days of records;
   * capacity and costs are not recorded, so they are used only when the user supplies them. Nothing is changed.
   */
  async simulate(tenantId: string, user: JwtUser, body: { change?: unknown; assumptions?: { capacityUnits?: number; variableCostPerUnitMinor?: number; fixedCostMinor?: number } }, now = new Date()) {
    this.viewer(tenantId, user);
    const change = body.change as fiTwin.Change | undefined;
    if (!change || typeof change !== "object" || typeof change.type !== "string") throw new BadRequestException("change is required");
    const scope = await this.scope(tenantId, {}, now);
    const range = fiRange(scope, await clinicDayZone(this.prisma, tenantId));
    const visits = { tenantId, startsAt: range, patient: { isSample: false } };
    const [billed, demand, noShows, attended] = await Promise.all([
      this.prisma.invoiceLine.aggregate({ where: { invoice: { tenantId, currency: scope.currency, issueDate: range, patient: { isSample: false } } }, _avg: { amountPaid: true } }),
      this.prisma.appointment.count({ where: { ...visits, status: { not: AppointmentStatus.CANCELLED } } }),
      this.prisma.appointment.count({ where: { ...visits, status: AppointmentStatus.NO_SHOW } }),
      this.prisma.appointment.count({ where: { ...visits, status: AppointmentStatus.COMPLETED } }),
    ]);
    const given = body.assumptions ?? {};
    const supplied = (["capacityUnits", "variableCostPerUnitMinor", "fixedCostMinor"] as const).filter((k) => given[k] !== undefined);
    for (const k of supplied) if (!Number.isFinite(given[k]) || given[k]! < 0) throw new BadRequestException(`${k} must be a number of 0 or more`);
    const baseline: fiTwin.Baseline = {
      currency: scope.currency,
      periodDays: 30,
      asOf: scope.to,
      priceMinor: billed._avg.amountPaid === null ? null : Math.round(Number(billed._avg.amountPaid) * 100),
      demandUnits: demand || null,
      capacityUnits: given.capacityUnits ?? null,
      noShowBps: noShows + attended ? Math.round((noShows * 10_000) / (noShows + attended)) : null,
      variableCostPerUnitMinor: given.variableCostPerUnitMinor ?? null,
      fixedCostMinor: given.fixedCostMinor ?? null,
    };
    let result: fiTwin.Simulation;
    try {
      result = fiTwin.simulate(baseline, change);
    } catch (e) {
      throw new BadRequestException(e instanceof Error ? e.message : "The change is not valid");
    }
    return { from: scope.from, to: scope.to, inputs: baseline, suppliedByUser: supplied, result };
  }

  async actions(tenantId: string, user: JwtUser) {
    this.viewer(tenantId, user);
    return { items: await this.store.list(tenantId) };
  }

  async events(tenantId: string, user: JwtUser, id: string) {
    this.viewer(tenantId, user);
    if (!(await this.store.get(tenantId, id))) throw new NotFoundException("Action not found");
    return { items: await this.store.events(tenantId, id) };
  }

  async command(tenantId: string, user: JwtUser, id: string, body: { command: unknown; expectedVersion: number }, now = new Date()) {
    const actor = this.viewer(tenantId, user);
    const cmd = parseCommand(body.command);
    if (cmd.type === "assign" && !(await this.prisma.user.findFirst({ where: { id: cmd.assigneeId, tenantId, deletedAt: null, deactivatedAt: null }, select: { id: true } }))) throw new NotFoundException("Assignee not found");
    if (cmd.type === "complete") await assertEvidenceExists(this.prisma, tenantId, cmd.evidence);
    if (cmd.type === "measure") await assertEvidenceExists(this.prisma, tenantId, cmd.measurement.sources);
    try {
      const item = await this.store.run(tenantId, id, cmd, actor, now.toISOString(), body.expectedVersion);
      await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: `fi.action.${cmd.type}`, resource: "FiAction", resourceId: id, metadata: { status: item.status, version: item.version } });
      return item;
    } catch (e) {
      throw asHttp(e);
    }
  }

  private async workQueue(tenantId: string, now: Date): Promise<CommandCenterAction[]> {
    const unsigned = { tenantId, status: EncounterStatus.DRAFT, createdAt: { lt: new Date(now.getTime() - 48 * 3_600_000) }, patient: { isSample: false } };
    const critical = { tenantId, status: LabCriticalAckStatus.OPEN };
    const denials = { tenantId, status: { in: ["OPEN", "IN_PROGRESS", "APPEALED"] } };
    const preauth = { tenantId, status: { in: ["SUBMITTED", "IN_REVIEW"] } };
    const waiting = { tenantId, status: "WAITING" as const };
    const [c, cMin, u, uMin, d, dMin, a, aMin, w, wMin] = await Promise.all([
      this.prisma.labCriticalAlert.count({ where: critical }),
      this.prisma.labCriticalAlert.aggregate({ where: critical, _min: { escalatedAt: true } }),
      this.prisma.encounter.count({ where: unsigned }),
      this.prisma.encounter.aggregate({ where: unsigned, _min: { createdAt: true } }),
      this.prisma.claimDenialWork.count({ where: denials }),
      this.prisma.claimDenialWork.aggregate({ where: denials, _min: { createdAt: true } }),
      this.prisma.insurancePreauthorisation.count({ where: preauth }),
      this.prisma.insurancePreauthorisation.aggregate({ where: preauth, _min: { createdAt: true } }),
      this.prisma.appointmentWaitlistEntry.count({ where: waiting }),
      this.prisma.appointmentWaitlistEntry.aggregate({ where: waiting, _min: { createdAt: true } }),
    ]);
    const item = (code: CommandCenterAction["code"], severity: CommandCenterAction["severity"], count: number, oldest: Date | null, href: string) => ({ code, severity, count, oldestAt: oldest?.toISOString() ?? null, href });
    return [
      item("CRITICAL_RESULTS_UNACKNOWLEDGED", "P0", c, cMin._min.escalatedAt, "/lab-orders?tab=critical"),
      item("VISIT_NOTES_UNSIGNED", "P1", u, uMin._min.createdAt, "/encounters"),
      item("CLAIM_DENIALS_OPEN", "P1", d, dMin._min.createdAt, "/front-desk/claims"),
      item("PREAUTHORISATIONS_PENDING", "P2", a, aMin._min.createdAt, "/front-desk/claims"),
      item("WAITLIST_PATIENTS_WAITING", "P2", w, wMin._min.createdAt, "/appointments"),
    ].filter((x) => x.count > 0);
  }

  /** Invoiced amount per service, with a margin only where the organisation has entered that service's direct cost. */
  private async services(tenantId: string, scope: fiMetrics.FiScope) {
    const lines = await this.prisma.invoiceLine.findMany({
      where: { invoice: { tenantId, currency: scope.currency, issueDate: fiRange(scope, await clinicDayZone(this.prisma, tenantId)), patient: { isSample: false } } },
      select: { purpose: true, amountPaid: true, quantity: true, serviceCatalogItemId: true, serviceCatalogItem: { select: { directCost: true, directCostCurrency: true } } },
    });
    const by = new Map<string, { catalogItemId: string | null; name: string; count: number; revenueMinor: number; directCostMinor: number | null; marginMinor: number | null }>();
    for (const l of lines) {
      const key = l.serviceCatalogItemId ?? l.purpose.trim().toLowerCase();
      const cost = l.serviceCatalogItem?.directCostCurrency === scope.currency && l.serviceCatalogItem.directCost !== null ? Math.round(Number(l.serviceCatalogItem.directCost) * 100) : null;
      const row = by.get(key) ?? { catalogItemId: l.serviceCatalogItemId, name: l.purpose.trim(), count: 0, revenueMinor: 0, directCostMinor: cost, marginMinor: null };
      row.count += 1;
      const paid = Math.round(Number(l.amountPaid) * 100);
      row.revenueMinor += paid;
      if (row.directCostMinor !== null) row.marginMinor = (row.marginMinor ?? 0) + paid - Math.round(row.directCostMinor * Number(l.quantity));
      by.set(key, row);
    }
    const items = [...by.values()].sort((a, b) => b.revenueMinor - a.revenueMinor).slice(0, 10);
    const known = items.filter((i) => i.directCostMinor !== null).length;
    // Doctor compensation, room use and overhead are not recorded, so a margin is never a full profit.
    return { currency: scope.currency, directCost: known === 0 ? ("UNKNOWN" as const) : known === items.length ? ("RECORDED" as const) : ("PARTIAL" as const), items };
  }

  /** The organisation enters or clears what one delivery of a service costs. */
  async setDirectCost(tenantId: string, user: JwtUser, catalogItemId: string, directCostMinor: number | null) {
    this.viewer(tenantId, user);
    const currency = (await this.scope(tenantId, {}, new Date())).currency;
    const { count } = await this.prisma.serviceCatalogItem.updateMany({
      where: { id: catalogItemId, tenantId },
      data: directCostMinor === null ? { directCost: null, directCostCurrency: null } : { directCost: directCostMinor / 100, directCostCurrency: currency },
    });
    if (!count) throw new NotFoundException("Service not found");
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "fi.service_cost_set", resource: "ServiceCatalogItem", resourceId: catalogItemId, metadata: { directCostMinor, currency } });
    return { catalogItemId, directCostMinor, currency };
  }

  /** Lapsed = completed a visit 90 to 180 days ago, none since and nothing booked ahead. */
  private async retention(tenantId: string, now: Date) {
    const lapseBefore = new Date(now.getTime() - 90 * DAY);
    const base = { tenantId, patient: { isSample: false, deletedAt: null } };
    const [older, since] = await Promise.all([
      this.prisma.appointment.findMany({ where: { ...base, status: AppointmentStatus.COMPLETED, startsAt: { gte: new Date(now.getTime() - 180 * DAY), lt: lapseBefore } }, select: { patientId: true }, distinct: ["patientId"] }),
      this.prisma.appointment.findMany({
        where: { ...base, startsAt: { gte: lapseBefore }, status: { in: [AppointmentStatus.COMPLETED, AppointmentStatus.CHECKED_IN, AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED] } },
        select: { patientId: true },
        distinct: ["patientId"],
      }),
    ]);
    const active = new Set(since.map((r) => r.patientId));
    return { cohortSize: older.length, lapsed: older.filter((r) => !active.has(r.patientId)).length };
  }
}

const bad = () => new BadRequestException("Invalid command");
const text = (v: unknown, max = 2000): string => {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw bad();
  return v.trim();
};
const texts = (v: unknown) => {
  if (!Array.isArray(v) || v.length > 50) throw bad();
  return v.map((x) => text(x));
};
const refs = (v: unknown) => {
  if (!Array.isArray(v) || v.length > 200) throw bad();
  return v.map((x) => ({ sourceType: text((x as { sourceType?: unknown })?.sourceType, 80), sourceId: text((x as { sourceId?: unknown })?.sourceId, 80) }));
};

/** The request body is untrusted: rebuild the command field by field so nothing extra reaches the engine. */
export function parseCommand(raw: unknown): fiActionCenter.Command {
  const c = (raw ?? {}) as Record<string, unknown>;
  switch (c.type) {
    case "investigate":
      return { type: "investigate", ...(c.note ? { note: text(c.note) } : {}) };
    case "analyze":
      return { type: "analyze", facts: texts(c.facts), causes: texts(c.causes) };
    case "recommend":
      return { type: "recommend", recommendation: text(c.recommendation) };
    case "approve":
    case "start":
    case "verify":
      return { type: c.type };
    case "assign": {
      if (c.dueAt && Number.isNaN(Date.parse(String(c.dueAt)))) throw bad();
      return { type: "assign", assigneeId: text(c.assigneeId, 80), ...(c.dueAt ? { dueAt: new Date(String(c.dueAt)).toISOString() } : {}) };
    }
    case "complete":
      return { type: "complete", evidence: refs(c.evidence) };
    case "measure": {
      const m = (c.measurement ?? {}) as Record<string, unknown>;
      if (!Number.isSafeInteger(m.baselineMinor) || !Number.isSafeInteger(m.observedMinor) || (m.direction && m.direction !== "INCREASE" && m.direction !== "DECREASE")) throw bad();
      return { type: "measure", measurement: { method: text(m.method), baselineMinor: m.baselineMinor as number, observedMinor: m.observedMinor as number, currency: text(m.currency, 3), sources: refs(m.sources), ...(m.direction ? { direction: m.direction as "INCREASE" | "DECREASE" } : {}) } };
    }
    case "dismiss":
    case "reopen":
      return { type: c.type, reason: text(c.reason) };
    case "compensate":
      return { type: "compensate", reason: text(c.reason), compensation: text(c.compensation) };
    default:
      throw bad();
  }
}

function asHttp(e: unknown): unknown {
  if (!(e instanceof fiActionCenter.ActionError)) return e;
  const body = { code: e.code, message: e.message };
  if (e.code === "NOT_FOUND" || e.code === "WRONG_ORGANISATION") return new NotFoundException(body);
  if (e.code === "FORBIDDEN" || e.code === "WRONG_BRANCH" || e.code === "NOT_ASSIGNEE") return new ForbiddenException(body);
  if (e.code === "VERSION_CONFLICT" || e.code === "ILLEGAL_TRANSITION") return new ConflictException(body);
  return e instanceof HttpException ? e : new UnprocessableEntityException(body);
}
