/** Q-786: the S04 Demo-only FRESH synthetic applicant seed: environment guard, password policy, fixture guard, create-only writes, audit, no reset/delete. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  S04_APPLICANT_AUDIT_ACTION, S04_APPLICANT_DOMAIN, assertAcceptableApplicantPassword, createFreshS04Applicant, freshApplicantStamp, freshS04ApplicantEmail,
} from "../../prisma/kx-s04-applicant.seed";
import { S04_FIXTURE_APPLICANT_EMAIL, S04_REVIEWER_EMAIL } from "../../prisma/kx-s04-reviewer.seed";

type Row = Record<string, any>;
const DEMO = { DEMO_SEED_ALLOWED: "true", KIORLY_ENV: "demo" };
const GOOD_PW = "Fresh-Synthetic-Passw0rd-xyz";
const NOW = new Date("2026-12-30T10:15:00.000Z");
const EMAIL_RE = /^applicant-20261230T101500Z-[0-9a-f]{6}@kx-test-only\.kiorly\.test$/;

function fake(opts: { fixture?: boolean; applicant?: boolean; collision?: boolean; reviewerClash?: boolean; auditFail?: boolean } = {}) {
  const { fixture = true, applicant = true } = opts;
  const state = { users: [] as Row[], audits: [] as Row[], writes: [] as string[], userFindCalls: [] as Row[], transactions: 0, rolledBack: 0 };
  const prisma = {
    market: { findFirst: async () => (fixture ? { id: "m1", status: "DRAFT" } : null) },
    tenant: { findFirst: async () => (fixture ? { id: "t1" } : null) },
    user: {
      findFirst: async ({ where }: { where: Row }) => {
        state.userFindCalls.push(where);
        if (where.email === S04_FIXTURE_APPLICANT_EMAIL) return applicant ? { id: "a1" } : null;
        if (where.email === S04_REVIEWER_EMAIL && where.NOT) return opts.reviewerClash ? { id: "c1" } : null;
        if (typeof where.email === "string" && where.email.startsWith("applicant-") && where.email !== S04_FIXTURE_APPLICANT_EMAIL) {
          return opts.collision ? { id: "collision" } : null;
        }
        return null;
      },
      create: async ({ data }: { data: Row }) => {
        state.writes.push("user.create");
        const row = { id: `u${state.users.length + 1}`, ...data };
        state.users.push(row);
        return row;
      },
      update: async () => { state.writes.push("user.update"); throw new Error("must never update an existing user"); },
      delete: async () => { state.writes.push("user.delete"); throw new Error("must never delete"); },
      upsert: async () => { state.writes.push("user.upsert"); throw new Error("must never upsert"); },
    },
    auditLog: {
      create: async ({ data }: { data: Row }) => {
        state.writes.push("auditLog.create");
        if (opts.auditFail) throw new Error("synthetic audit failure");
        state.audits.push(data); return data;
      },
      update: async () => { state.writes.push("auditLog.update"); throw new Error("must never update an audit row"); },
      delete: async () => { state.writes.push("auditLog.delete"); throw new Error("must never delete an audit row"); },
    },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
      state.transactions += 1;
      const snap = { users: state.users.length, audits: state.audits.length, writes: state.writes.length };
      try { return await fn(prisma); } catch (e) {
        state.users.length = snap.users; state.audits.length = snap.audits; state.writes.length = snap.writes; state.rolledBack += 1; throw e;
      }
    },
  };
  return { prisma: prisma as never, state };
}
const silent = async <T>(fn: () => Promise<T>): Promise<{ value: T; out: string }> => {
  const out: string[] = []; const log = console.log; console.log = (...a: unknown[]) => { out.push(a.map(String).join(" ")); };
  try { return { value: await fn(), out: out.join("\n") }; } finally { console.log = log; }
};

describe("Q-786 fresh S04 applicant: pure helpers", () => {
  it("builds applicant-<UTC stamp>-<random>@kx-test-only.kiorly.test and rejects malformed stamps/suffixes", () => {
    assert.equal(freshS04ApplicantEmail(NOW, "a1b2c3"), "applicant-20261230T101500Z-a1b2c3@kx-test-only.kiorly.test");
    assert.equal(freshApplicantStamp("applicant-20261230T101500Z-a1b2c3@kx-test-only.kiorly.test"), "20261230T101500Z-a1b2c3");
    assert.ok(freshS04ApplicantEmail(NOW).endsWith(`@${S04_APPLICANT_DOMAIN}`));
    assert.throws(() => freshS04ApplicantEmail(new Date("not a date"), "a1b2c3"), /valid timestamp/);
    assert.throws(() => freshS04ApplicantEmail(NOW, "XYZ"), /6 lowercase hex/);
    assert.throws(() => freshApplicantStamp("applicant-@kx-test-only.kiorly.test"), /unexpected/);
    assert.throws(() => freshApplicantStamp("someone@example.com"), /unexpected/);
  });
  it("password policy: >= 16 chars, no account/product name, no edge whitespace, never echoes the value", () => {
    assert.doesNotThrow(() => assertAcceptableApplicantPassword(GOOD_PW));
    for (const bad of ["short", "A".repeat(15), "Fresh-applicant-pass-123", "Fresh-Kiorly-pass-1234", ` ${"x".repeat(20)}`, `${"x".repeat(20)} `]) {
      assert.throws(() => assertAcceptableApplicantPassword(bad), (e: unknown) => !(e as Error).message.includes(bad));
    }
  });
});

describe("Q-786 fresh S04 applicant: create path", () => {
  it("creates ONE new PHYSICIAN user in the [TEST_ONLY] tenant plus one s04.applicant.created audit row; no update/delete/reset; password and e-mail never in audit or output", async () => {
    const f = fake();
    const { value, out } = await silent(() => createFreshS04Applicant(f.prisma, GOOD_PW, DEMO, NOW));
    assert.match(value.email, EMAIL_RE);
    assert.equal(value.userId, "u1");
    assert.deepEqual(f.state.writes, ["user.create", "auditLog.create"]);
    const u = f.state.users[0]!;
    assert.equal(u.email, value.email);
    assert.equal(u.tenantId, "t1");
    assert.equal(u.role, "PHYSICIAN");
    assert.match(u.displayName, /^\[TEST_ONLY\] Applicant 20261230T101500Z-[0-9a-f]{6}$/);
    assert.ok(typeof u.passwordHash === "string" && u.passwordHash.startsWith("$2") && u.passwordHash !== GOOD_PW, "password is bcrypt-hashed, never stored raw");
    assert.equal(u.deactivatedAt, undefined);
    const a = f.state.audits[0]!;
    assert.equal(a.action, S04_APPLICANT_AUDIT_ACTION);
    assert.equal(a.tenantId, "t1");
    assert.equal(a.actorId, null);
    assert.equal(a.resource, "S04Applicant");
    assert.deepEqual(a.metadata, { synthetic: true, role: "PHYSICIAN", stamp: value.email.slice("applicant-".length, value.email.indexOf("@")) });
    const auditJson = JSON.stringify(f.state.audits);
    assert.ok(!auditJson.includes(GOOD_PW) && !auditJson.includes(value.email), "audit metadata carries no password and no e-mail");
    assert.ok(out.includes(value.email), "the created synthetic e-mail is printed for the caller");
    assert.ok(!out.includes(GOOD_PW), "the password is never printed");
  });

  it("two runs at the same timestamp create TWO distinct applicants (random suffix), never a reset of the first", async () => {
    const f = fake();
    const a = (await silent(() => createFreshS04Applicant(f.prisma, GOOD_PW, DEMO, NOW))).value;
    const b = (await silent(() => createFreshS04Applicant(f.prisma, GOOD_PW, DEMO, NOW))).value;
    assert.notEqual(a.email, b.email);
    assert.equal(f.state.users.length, 2);
    assert.equal(f.state.users[0]!.email, a.email);
    assert.equal(f.state.users[1]!.email, b.email);
    assert.deepEqual(f.state.writes, ["user.create", "auditLog.create", "user.create", "auditLog.create"]);
    assert.equal(f.state.audits.length, 2);
  });

  it("refuses outside the Demo seed guard, before any database call", async () => {
    for (const env of [{}, { KIORLY_ENV: "demo" }, { DEMO_SEED_ALLOWED: "true" }, { DEMO_SEED_ALLOWED: "true", KIORLY_ENV: "production" }, { DEMO_SEED_ALLOWED: "true", KIORLY_ENV: "demo", ENV_TAG: "pilot" }]) {
      const f = fake();
      await assert.rejects(() => createFreshS04Applicant(f.prisma, GOOD_PW, env, NOW), /refused|DEMO_SEED_ALLOWED|production|declared/);
      assert.equal(f.state.writes.length, 0);
      assert.equal(f.state.userFindCalls.length, 0);
    }
  });

  it("refuses a weak password before any database call and never echoes it", async () => {
    const f = fake();
    for (const bad of ["short", "Fresh-applicant-pass-123", "Fresh-Kiorly-pass-1234"]) {
      await assert.rejects(() => createFreshS04Applicant(f.prisma, bad, DEMO, NOW), (e: unknown) => !(e as Error).message.includes(bad));
      assert.equal(f.state.writes.length, 0);
      assert.equal(f.state.userFindCalls.length, 0);
    }
  });

  it("fails closed when the [TEST_ONLY] fixture is absent (not the Demo database) and writes nothing", async () => {
    for (const opts of [{ fixture: false }, { applicant: false }, { reviewerClash: true }]) {
      const f = fake(opts);
      await assert.rejects(() => createFreshS04Applicant(f.prisma, GOOD_PW, DEMO, NOW), /refused|absent/);
      assert.equal(f.state.writes.length, 0);
    }
  });

  it("collision on every attempt fails closed with no user and no audit row (nothing is overwritten or deleted)", async () => {
    const f = fake({ collision: true });
    await assert.rejects(() => createFreshS04Applicant(f.prisma, GOOD_PW, DEMO, NOW), /could not allocate a unique synthetic applicant/);
    assert.equal(f.state.users.length, 0);
    assert.equal(f.state.writes.length, 0);
    assert.ok(f.state.userFindCalls.some((w) => typeof w.email === "string" && w.email.startsWith("applicant-")), "collision check ran");
  });

  it("the user and its audit row are written in ONE transaction; a failed audit insert rolls the user back and logs no success", async () => {
    const f = fake();
    await silent(() => createFreshS04Applicant(f.prisma, GOOD_PW, DEMO, NOW));
    assert.equal(f.state.transactions, 1);
    assert.deepEqual(f.state.writes, ["user.create", "auditLog.create"]);
    assert.equal(f.state.rolledBack, 0);
    const bad = fake({ auditFail: true });
    const lines: string[] = []; const log = console.log; console.log = (...a: unknown[]) => { lines.push(a.map(String).join(" ")); };
    try {
      await assert.rejects(() => createFreshS04Applicant(bad.prisma, GOOD_PW, DEMO, NOW), /synthetic audit failure/);
    } finally { console.log = log; }
    assert.equal(bad.state.transactions, 1);
    assert.equal(bad.state.rolledBack, 1);
    assert.equal(bad.state.users.length, 0, "no orphan user after the failed audit insert");
    assert.equal(bad.state.audits.length, 0);
    assert.ok(!lines.join("\n").includes("created applicant-"), "no success log line when the transaction rolls back");
  });
});
