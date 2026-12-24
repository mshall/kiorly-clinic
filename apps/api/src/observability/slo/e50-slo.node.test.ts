import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { describe, it } from "node:test";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { slo as engine } from "@kiorly/engines";
import type { JwtUser } from "../../auth/jwt-user";
import { ApiStats, apiStats } from "./api-stats";
import { classOf, ROUTE_CLASSES } from "./slo-definitions";
import { SloController } from "./slo.controller";
import { evaluateSlos, SloService, sloStatsEnabled } from "./slo.service";
import { sloStatsMiddleware } from "./slo-stats.middleware";

const T0 = 1_800_000_000_000;
const minute = 60_000;
const feed = (s: ApiStats, path: string, n: number, status: number, ms: number, at: number) => { for (let i = 0; i < n; i++) s.record("GET", path, status, ms, at); };
const user = (role: UserRole, email = "u@x.test"): JwtUser => ({ userId: "u", tenantId: role === UserRole.PLATFORM_SUPER_ADMIN ? null : "t", email, role, additionalRoles: [] });

describe("E50 SLO engine adapter (shared @kiorly/engines)", () => {
  it("uses the shared package: a 14.4x burn over 1 h and 5 min pages, 6x over 1 h and 30 min tickets, healthy traffic is NONE", () => {
    const s = { name: "x", target: 0.999, windowDays: 30 };
    assert.equal(engine.evaluateRetained(s, { m5: { good: 80, total: 100 }, m30: { good: 80, total: 100 }, h1: { good: 80, total: 100 } }).severity, "PAGE");
    assert.equal(engine.evaluateRetained(s, { m5: { good: 1000, total: 1000 }, m30: { good: 99_000, total: 100_000 }, h1: { good: 99_000, total: 100_000 } }).severity, "TICKET");
    assert.equal(engine.evaluateRetained(s, { m5: { good: 100, total: 100 }, m30: { good: 100, total: 100 }, h1: { good: 100, total: 100 } }).severity, "NONE");
  });
});

describe("E50 route classes and process-local statistics", () => {
  it("ids collapse so cardinality stays bounded, and routes land in one class", () => {
    assert.equal(ApiStats.routeClass("get", "/api/v1/patients/cmx4jlz190015ocs3skwxjjf4/notes?x=1"), "GET /patients/:id/notes");
    assert.equal(classOf("POST /marketplace/v1/care-plan-requests"), "machine_api");
    assert.equal(classOf("GET /billing/payments"), "money");
    assert.equal(classOf("GET /appointments"), "clinical");
    assert.equal(classOf("GET /public/clinics"), "public_links");
    assert.equal(classOf("GET /health/ready"), null, "probes are excluded");
    assert.ok(ROUTE_CLASSES.every((c) => c.availabilityTarget > 0.98 && c.availabilityTarget < 1));
  });
  it("counts only the retained window, caps routes and samples, and ignores 4xx for availability", () => {
    const s = new ApiStats();
    feed(s, "/api/v1/appointments", 50, 200, 40, T0); feed(s, "/api/v1/appointments", 5, 500, 40, T0); feed(s, "/api/v1/appointments", 20, 404, 10, T0);
    assert.deepEqual(s.availabilityCounts((k) => k.includes("/appointments"), 5, T0 + minute), { good: 70, total: 75 });
    assert.deepEqual(s.availabilityCounts((k) => k.includes("/appointments"), 5, T0 + 10 * minute), { good: 0, total: 0 }, "outside the window");
    for (let i = 0; i < 600; i++) s.record("GET", `/r${i}`, 200, 1, T0);
    assert.ok(s.routeCount() <= 400);
    for (let i = 0; i < 700; i++) s.record("GET", "/api/v1/appointments", 200, 1, T0 + 2 * minute);
    assert.ok(s.latencyCounts((k) => k.includes("/appointments"), 500, 5, T0 + 3 * minute).total <= 1000);
  });
});

describe("E50 burn-rate evaluation per class", () => {
  it("a failing clinical class pages while other classes stay NONE; latency burns separately", () => {
    const s = new ApiStats();
    feed(s, "/api/v1/appointments", 100, 500, 20, T0 - minute); // clinical: everything failing in the last minutes
    feed(s, "/api/v1/billing/payments", 300, 200, 20, T0 - minute);
    feed(s, "/api/v1/public/clinics", 100, 200, 900, T0 - minute); // public: fast burn on latency only
    const ev = evaluateSlos(s, T0);
    const by = (o: string) => ev.rows.find((r) => r.objective === o)!;
    assert.equal(by("clinical-availability").severity, "PAGE");
    assert.equal(by("money-availability").severity, "NONE");
    assert.equal(by("public_links-availability").severity, "NONE");
    assert.equal(by("public_links-latency").severity, "PAGE");
    assert.equal(ev.worst, "PAGE");
    assert.equal(by("clinical-availability").remainingBudgetHour, 0);
  });
  it("no traffic is not an alert", () => {
    assert.equal(evaluateSlos(new ApiStats(), T0).worst, "NONE");
  });
  it("tick logs a class once per transition, not every minute", () => {
    const s = new ApiStats(); const svc = new SloService(s);
    feed(s, "/api/v1/appointments", 100, 500, 20, T0 - minute);
    assert.ok(svc.tick(T0).changed.some((c) => c.startsWith("clinical-availability:NONE->PAGE")));
    assert.deepEqual(svc.tick(T0 + 1000).changed, []);
    assert.ok(svc.tick(T0 + 90 * minute).changed.some((c) => c.startsWith("clinical-availability:PAGE->NONE")), "recovers once the burn leaves the window");
  });
});

describe("E50 endpoint gating and middleware", () => {
  it("is ON by default and off only when SLO_STATS_ENABLED is 'false' (founder order 26 Dec 2026)", () => {
    assert.equal(sloStatsEnabled({}), true);
    assert.equal(sloStatsEnabled({ SLO_STATS_ENABLED: "1" }), true);
    assert.equal(sloStatsEnabled({ SLO_STATS_ENABLED: "true" }), true);
    assert.equal(sloStatsEnabled({ SLO_STATS_ENABLED: "false" }), false);
    assert.equal(sloStatsEnabled({ SLO_STATS_ENABLED: " False " }), false);
  });
  it("platform operators only; 404 while off, report and metrics while on", () => {
    const c = new SloController(new SloService(new ApiStats()));
    const prev = process.env.SLO_STATS_ENABLED;
    try {
      process.env.SLO_STATS_ENABLED = "false";
      assert.throws(() => c.report(user(UserRole.GROUP_ADMIN)), ForbiddenException, "an organisation admin is refused even before the flag");
      assert.throws(() => c.report(user(UserRole.PLATFORM_SUPER_ADMIN)), NotFoundException);
      process.env.SLO_STATS_ENABLED = "true";
      assert.throws(() => c.report(user(UserRole.CLINIC_ADMIN)), ForbiddenException);
      const r = c.report(user(UserRole.PLATFORM_SUPER_ADMIN));
      assert.equal(r.worst, "NONE"); assert.equal(r.objectives.length, ROUTE_CLASSES.length * 2);
      const m = c.metrics(user(UserRole.PLATFORM_SUPER_ADMIN));
      assert.match(m, /kiorly_slo_burn_rate\{objective="clinical-availability",window="h1"\} 0/); assert.match(m, /kiorly_slo_alert\{objective="money-latency"\} 0/);
    } finally { if (prev === undefined) delete process.env.SLO_STATS_ENABLED; else process.env.SLO_STATS_ENABLED = prev; }
  });
  it("the middleware records status and latency on finish, and never throws into the request", () => {
    apiStats.reset();
    const res = new EventEmitter() as EventEmitter & { statusCode: number };
    res.statusCode = 503;
    let called = 0;
    sloStatsMiddleware({ method: "GET", originalUrl: "/api/v1/appointments?x=1" } as never, res as never, () => { called++; });
    res.emit("finish");
    assert.equal(called, 1);
    assert.equal(apiStats.availabilityCounts((k) => k === "GET /appointments", 5).total, 1);
    assert.equal(apiStats.availabilityCounts((k) => k === "GET /appointments", 5).good, 0);
    const bad = new EventEmitter() as EventEmitter & { statusCode: number };
    sloStatsMiddleware({ method: "GET", get originalUrl(): string { throw new Error("boom"); } } as never, bad as never, () => undefined);
    assert.doesNotThrow(() => bad.emit("finish"));
    apiStats.reset();
  });
});
