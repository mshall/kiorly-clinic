/** W596: the S04 Demo-only reviewer seed: environment guard, password policy, database guard, grace backdating, retire. Fake Prisma, no database, no secret. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  S04_FIXTURE_APPLICANT_EMAIL, S04_GRACE_BACKDATE_DAYS, S04_REVIEWER_EMAIL, assertAcceptablePassword, assertDemoFixtureDatabase, assertDemoSeedEnvironment,
  ensureS04Reviewer, retireS04Reviewer, s04AuditChecklistKeys, s04AuditReviewDurationMs, s04ReviewerStatus,
} from "../../prisma/kx-s04-reviewer.seed";
import { privilegedMfaGraceDays_forTest } from "./kx-s04-reviewer.test-helpers";

type Row = Record<string, any>;
const DEMO = { DEMO_SEED_ALLOWED: "true", KIORLY_ENV: "demo" };
const GOOD_PASSWORD = "Synthetic-Only-Passw0rd-xyz";

function fake(opts: { fixture?: boolean; applicant?: boolean; reviewer?: Row | null; clash?: boolean; auditGroups?: Row[]; latestApproved?: Row | null; applicantRow?: Row | null } = {}) {
  const { fixture = true, applicant = true } = opts;
  const state = { reviewer: opts.reviewer ?? null as Row | null, sessions: 2, audits: [] as Row[], created: [] as Row[], auditGroups: opts.auditGroups ?? [] as Row[], latestApproved: opts.latestApproved ?? null as Row | null, calls: [] as Row[] };
  const prisma = {
    market: { findFirst: async () => (fixture ? { id: "m1", status: "DRAFT" } : null) },
    tenant: { findFirst: async () => (fixture ? { id: "t1" } : null) },
    user: {
      findFirst: async ({ where }: { where: Row }) => {
        if (where.email === S04_FIXTURE_APPLICANT_EMAIL) return applicant ? { id: "a1" } : null;
        if (where.email === S04_REVIEWER_EMAIL && where.NOT) return opts.clash ? { id: "c1" } : null;
        if (where.email === S04_REVIEWER_EMAIL) return state.reviewer;
        return null;
      },
      create: async ({ data }: { data: Row }) => { state.created.push(data); state.reviewer = { id: "r1", ...data }; return state.reviewer; },
      update: async ({ data }: { data: Row }) => { state.reviewer = { ...state.reviewer, ...data }; return state.reviewer; },
    },
    userSession: { updateMany: async () => { state.sessions = 0; return { count: 1 }; } },
    auditLog: {
      create: async ({ data }: { data: Row }) => { state.audits.push(data); return data; },
      groupBy: async (args: Row) => { state.calls.push({ op: "auditGroupBy", where: args.where }); return state.auditGroups; },
      findFirst: async (args: Row) => { state.calls.push({ op: "auditFindFirst", where: args.where }); return state.latestApproved; },
    },
    clinicianVerification: {
      findFirst: async () => {
        if (opts.applicantRow !== undefined) return opts.applicantRow;
        return applicant ? { status: "PENDING", tenantId: "t1", tenant: { name: "[TEST_ONLY] KX Pricing Fixture (removable)" } } : null;
      },
      count: async () => 1,
    },
  };
  return { prisma: prisma as never, state };
}
const silent = async <T>(fn: () => Promise<T>): Promise<T> => { const l = console.log; console.log = () => undefined; try { return await fn(); } finally { console.log = l; } };

describe("S04 reviewer: environment guard", () => {
  it("refuses without DEMO_SEED_ALLOWED=true", () => assert.throws(() => assertDemoSeedEnvironment({ KIORLY_ENV: "demo" }), /DEMO_SEED_ALLOWED/));
  it("refuses production, live and an undeclared environment", () => {
    for (const e of ["prod", "production", "PROD", "live", "prd"]) assert.throws(() => assertDemoSeedEnvironment({ DEMO_SEED_ALLOWED: "true", KIORLY_ENV: e }), /production/);
    assert.throws(() => assertDemoSeedEnvironment({ DEMO_SEED_ALLOWED: "true", KIORLY_ENV: "demo", ENV_TAG: "prod" }), /production/);
    assert.throws(() => assertDemoSeedEnvironment({ DEMO_SEED_ALLOWED: "true" }), /not declared/);
  });
  it("W613 (W609 F2): reuses the shared guard: unknown or pilot-like names and a production-looking DATABASE_URL are refused too", () => {
    for (const e of ["pilot", "prod-eu", "uat", "Pilot"]) assert.throws(() => assertDemoSeedEnvironment({ DEMO_SEED_ALLOWED: "true", KIORLY_ENV: e }), /unknown environment|production/, e);
    assert.throws(() => assertDemoSeedEnvironment({ ...DEMO, DATABASE_URL: "postgresql://u@h.internal:5432/prod" }), /looks like production/);
    assert.throws(() => assertDemoSeedEnvironment({ ...DEMO, ALLOW_PRODUCTION_DEMO_SEED: "1" }), /no override/);
  });
  it("allows the Demo declaration", () => assert.doesNotThrow(() => assertDemoSeedEnvironment(DEMO)));
});

describe("S04 reviewer: password policy", () => {
  it("accepts a long synthetic value and never echoes a refused one", () => {
    assert.doesNotThrow(() => assertAcceptablePassword(GOOD_PASSWORD));
    for (const bad of ["short", "", " leading-space-0123456789", "my-reviewer-password-123456", "Kiorly-Password-123456789"]) {
      try { assertAcceptablePassword(bad); assert.fail("accepted"); } catch (e) { assert.ok(!String((e as Error).message).includes(bad) || bad === "", "the message must not echo the value"); }
    }
    assert.throws(() => assertAcceptablePassword("x".repeat(15)));
  });
});

describe("S04 reviewer: database guard and ensure", () => {
  it("refuses a database without the synthetic fixture (the pilot shape)", async () => {
    await assert.rejects(() => assertDemoFixtureDatabase(fake({ fixture: false }).prisma), /not the Demo database/);
    await assert.rejects(() => assertDemoFixtureDatabase(fake({ applicant: false }).prisma), /applicant is absent/);
    await assert.rejects(() => ensureS04Reviewer(fake({ fixture: false }).prisma, GOOD_PASSWORD, DEMO), /TEST_ONLY market is absent/);
  });
  it("refuses when the reviewer address already belongs to a tenant user", async () => {
    await assert.rejects(() => assertDemoFixtureDatabase(fake({ clash: true }).prisma), /already used by a tenant user/);
  });
  it("refuses outside the Demo environment before any database access", async () => {
    const f = fake();
    await assert.rejects(() => ensureS04Reviewer(f.prisma, GOOD_PASSWORD, { KIORLY_ENV: "demo" }), /DEMO_SEED_ALLOWED/);
    assert.equal(f.state.created.length, 0);
  });
  it("creates a platform user without tenant, MFA off, enrolment grace already expired, password only as a hash", async () => {
    const f = fake();
    const now = new Date("2026-12-27T08:00:00Z");
    const out = await silent(() => ensureS04Reviewer(f.prisma, GOOD_PASSWORD, DEMO, now));
    assert.equal(out.created, true);
    const row = f.state.created[0]!;
    assert.equal(row.tenantId, null);
    assert.equal(row.role, "PLATFORM_SUPER_ADMIN");
    assert.equal(row.mfaEnabled, false);
    assert.ok(typeof row.passwordHash === "string" && row.passwordHash !== GOOD_PASSWORD && row.passwordHash.startsWith("$2"));
    assert.ok(!JSON.stringify(f.state.audits).includes(GOOD_PASSWORD));
    const ageDays = (now.getTime() - (row.mfaGraceStartedAt as Date).getTime()) / 86_400_000;
    assert.equal(ageDays, S04_GRACE_BACKDATE_DAYS);
    assert.ok(ageDays > privilegedMfaGraceDays_forTest().max, "the backdated grace is already expired for the longest configurable grace");
    assert.equal(f.state.audits[0]?.action, "s04.reviewer.provisioned");
  });
  it("a re-ensure replaces the password, revokes sessions and keeps an enrolled authenticator", async () => {
    const f = fake({ reviewer: { id: "r1", tenantId: null, mfaEnabled: true, passwordHash: "old" } });
    await silent(() => ensureS04Reviewer(f.prisma, GOOD_PASSWORD, DEMO));
    assert.equal(f.state.reviewer?.mfaEnabled, true, "ensure never removes MFA");
    assert.equal(f.state.reviewer?.mfaGraceStartedAt, undefined, "an enrolled account keeps its state");
    assert.notEqual(f.state.reviewer?.passwordHash, "old");
    assert.equal(f.state.sessions, 0);
  });
});

describe("S04 reviewer: retire and status", () => {
  it("retire deactivates, replaces the hash, removes the authenticator and revokes sessions; a second retire is a no-op", async () => {
    const f = fake({ reviewer: { id: "r1", tenantId: null, mfaEnabled: true, passwordHash: "h", mfaTotpSecret: "s" } });
    assert.deepEqual(await silent(() => retireS04Reviewer(f.prisma, DEMO)), { retired: true });
    assert.ok(f.state.reviewer?.deactivatedAt instanceof Date);
    assert.equal(f.state.reviewer?.mfaEnabled, false);
    assert.equal(f.state.reviewer?.mfaTotpSecret, null);
    assert.notEqual(f.state.reviewer?.passwordHash, "h");
    assert.equal(f.state.sessions, 0);
    assert.equal(f.state.audits.at(-1)?.action, "s04.reviewer.retired");
    assert.deepEqual(await silent(() => retireS04Reviewer(fake().prisma, DEMO)), { retired: false });
    const again = fake({ reviewer: { id: "r1", tenantId: null, deactivatedAt: new Date() } });
    assert.deepEqual(await silent(() => retireS04Reviewer(again.prisma, DEMO)), { retired: false });
    assert.equal(again.state.audits.length, 0, "an already retired account writes no second audit event");
  });
  it("retire also refuses outside the Demo environment", async () => {
    await assert.rejects(() => retireS04Reviewer(fake().prisma, { KIORLY_ENV: "production", DEMO_SEED_ALLOWED: "true" }), /production/);
  });
  it("status reports booleans and counts only", async () => {
    const f = fake({ reviewer: { id: "r1", tenantId: null, mfaEnabled: false, deactivatedAt: null } });
    const s = await silent(() => s04ReviewerStatus(f.prisma, DEMO));
    assert.deepEqual(s, { reviewerExists: true, reviewerActive: true, reviewerMfaEnabled: false, applicantStatus: "PENDING", pendingTotal: 1, pendingSynthetic: 1, audit: { scope: "TEST_ONLY_TENANT", actions: { "clinician.verification.approved": { count: 0, latestAt: null }, "s04.reviewer.provisioned": { count: 0, latestAt: null }, "s04.reviewer.retired": { count: 0, latestAt: null } }, approvedRow: null } });
    assert.ok(!JSON.stringify(s).includes("@"), "no address or name in the status");
  });
});

describe("Q-783: read-only tenant-scoped audit summary on status", () => {
  const T1 = "[TEST_ONLY] KX Pricing Fixture (removable)";
  it("counts and latest timestamps per action; approved checklist KEY NAMES and reviewDurationMs only; metadata free text never printed", async () => {
    const at = new Date("2026-12-30T10:00:00.000Z");
    const f = fake({
      auditGroups: [
        { action: "clinician.verification.approved", _count: { _all: 1 }, _max: { createdAt: at } },
        { action: "s04.reviewer.provisioned", _count: { _all: 2 }, _max: { createdAt: new Date("2026-12-29T09:00:00.000Z") } },
        { action: "s04.reviewer.retired", _count: { _all: 0 }, _max: { createdAt: null } },
        { action: "some.other.action", _count: { _all: 99 }, _max: { createdAt: at } },
      ],
      latestApproved: { metadata: { checklist: { specialtyCertificate: "secret-doc-ref-FREE", syndicateCard: true, degree: { ref: "x" } }, reviewDurationMs: 1234.6, reason: "FREE TEXT REASON SECRET", profession: "PHYSICIAN", nextReverifyAt: "2027-01-01T00:00:00.000Z" } },
    });
    const s = await silent(() => s04ReviewerStatus(f.prisma, DEMO));
    assert.deepEqual(s.audit.actions, {
      "clinician.verification.approved": { count: 1, latestAt: "2026-12-30T10:00:00.000Z" },
      "s04.reviewer.provisioned": { count: 2, latestAt: "2026-12-29T09:00:00.000Z" },
      "s04.reviewer.retired": { count: 0, latestAt: null },
    });
    assert.deepEqual(s.audit.approvedRow, { checklistKeys: ["degree", "specialtyCertificate", "syndicateCard"], reviewDurationMs: 1235 });
    assert.equal(s.audit.scope, "TEST_ONLY_TENANT");
    const printed = JSON.stringify(s);
    for (const secret of ["FREE TEXT REASON SECRET", "secret-doc-ref-FREE", "PHYSICIAN", "2027-01-01", "some.other.action"]) assert.ok(!printed.includes(secret), `audit output must not contain ${secret}`);
    // both audit queries are filtered by the exact fixture tenant and the three allowed actions
    const g = f.state.calls.find((c) => c.op === "auditGroupBy") as Row;
    assert.equal(g.where.tenantId, "t1");
    assert.deepEqual(g.where.action.in, ["clinician.verification.approved", "s04.reviewer.provisioned", "s04.reviewer.retired"]);
    const ff = f.state.calls.find((c) => c.op === "auditFindFirst") as Row;
    assert.deepEqual(ff.where, { tenantId: "t1", action: "clinician.verification.approved" });
  });

  it("fails closed: no applicant, a non-TEST_ONLY tenant or a missing tenant id issues no audit query and returns zeros/null", async () => {
    for (const applicantRow of [null, { status: "PENDING", tenantId: "t9", tenant: { name: "Real Clinic" } }, { status: "PENDING", tenantId: null, tenant: null }, { status: "PENDING", tenantId: "t1" }]) {
      const f = fake({ applicantRow });
      const s = await silent(() => s04ReviewerStatus(f.prisma, DEMO));
      assert.equal(s.audit.scope, "TEST_ONLY_TENANT");
      assert.equal(s.audit.approvedRow, null);
      assert.equal(s.audit.actions["clinician.verification.approved"].count, 0);
      assert.equal(f.state.calls.filter((c) => String(c.op).startsWith("audit")).length, 0, "no audit query without a [TEST_ONLY] tenant");
    }
  });

  it("malformed metadata and checklist keys fail safe (keys bounded/sorted/filtered; duration only finite 0..24h)", () => {
    assert.deepEqual(s04AuditChecklistKeys(null), []);
    assert.deepEqual(s04AuditChecklistKeys({ checklist: null }), []);
    assert.deepEqual(s04AuditChecklistKeys({ checklist: ["a"] }), []);
    assert.deepEqual(s04AuditChecklistKeys({ checklist: { "<bad key>": true, good_key: 1, "a.b:c": 2 } }), ["a.b:c", "good_key"]);
    assert.deepEqual(s04AuditChecklistKeys({ checklist: Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`k${String(i).padStart(3, "0")}`, true])) }).length, 64);
    for (const bad of [-1, NaN, Infinity, 86_400_001, "5", null]) assert.equal(s04AuditReviewDurationMs({ reviewDurationMs: bad }), null);
    assert.equal(s04AuditReviewDurationMs({ reviewDurationMs: 0 }), 0);
    assert.equal(s04AuditReviewDurationMs({ reviewDurationMs: 86_400_000 }), 86_400_000);
    assert.equal(s04AuditReviewDurationMs(null), null);
  });

  it("an approved row with null metadata still reports the row as present with empty keys and null duration", async () => {
    const f = fake({ latestApproved: { metadata: null } });
    const s = await silent(() => s04ReviewerStatus(f.prisma, DEMO));
    assert.deepEqual(s.audit.approvedRow, { checklistKeys: [], reviewDurationMs: null });
  });
});
