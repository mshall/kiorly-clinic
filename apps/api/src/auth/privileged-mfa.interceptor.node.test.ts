import "reflect-metadata";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { APP_INTERCEPTOR, NestFactory } from "@nestjs/core";
import {
  CallHandler,
  CanActivate,
  Controller,
  ExecutionContext,
  Get,
  Injectable,
  Module,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { firstValueFrom, of } from "rxjs";
import type { JwtUser } from "./jwt-user";
import { PrismaService } from "../prisma/prisma.service";
import { PrivilegedMfaGuard } from "./privileged-mfa.guard";
import { PrivilegedMfaInterceptor } from "./privileged-mfa.interceptor";
import { resetPrivilegedMfaAuditThrottleForTests } from "./privileged-mfa.guard";

const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

type UserRow = {
  mfaEnabled: boolean;
  isTenantOwner: boolean;
  mfaGraceStartedAt: Date | null;
  tenantId?: string | null;
} | null;

type FindArgs = {
  where?: { id?: string; deletedAt?: null; mfaGraceStartedAt?: null };
  select?: Record<string, boolean>;
};
type UpdateArgs = {
  where?: { id?: string; deletedAt?: null; mfaGraceStartedAt?: null };
  data?: { mfaGraceStartedAt?: Date | null };
};
type AuditCreateArgs = { data?: Record<string, unknown> };

const OWNER: JwtUser = {
  userId: "u-owner",
  tenantId: "tenant-1",
  email: "owner@example.test",
  role: UserRole.GROUP_ADMIN,
  isTenantOwner: true,
};
const NURSE: JwtUser = {
  userId: "u-nurse",
  tenantId: "tenant-1",
  email: "nurse@example.test",
  role: UserRole.NURSE,
};

const EXPECTED_MFA_PAYLOAD = {
  message: "Multi-factor authentication must be enabled for this role before using billing or the application",
  errorCode: "MFA_SETUP_REQUIRED",
  graceExpired: true,
};

const unenrolledOwner = (overrides: Partial<NonNullable<UserRow>> = {}): NonNullable<UserRow> => ({
  mfaEnabled: false,
  isTenantOwner: true,
  mfaGraceStartedAt: null,
  tenantId: "tenant-1",
  ...overrides,
});

function fakePrisma(userId: string, initialRow: UserRow) {
  const state = {
    row: initialRow ? { ...initialRow, tenantId: initialRow.tenantId ?? "tenant-1" } : null,
  };
  const queries: FindArgs[] = [];
  const updates: UpdateArgs[] = [];
  const audits: Array<Record<string, unknown>> = [];
  const prisma = {
    user: {
      findFirst: async (args: FindArgs) => {
        queries.push(args);
        if (!state.row) return null;
        const keys = Object.keys(args.select ?? {});
        if (keys.length === 1 && keys[0] === "mfaGraceStartedAt") {
          return { mfaGraceStartedAt: state.row.mfaGraceStartedAt };
        }
        return { ...state.row };
      },
      updateMany: async (args: UpdateArgs) => {
        updates.push(args);
        if (!state.row) return { count: 0 };
        if (args.where?.id !== userId) return { count: 0 };
        if (args.where?.mfaGraceStartedAt === null && state.row.mfaGraceStartedAt !== null) return { count: 0 };
        const next = args.data?.mfaGraceStartedAt;
        if (next !== undefined) state.row.mfaGraceStartedAt = next;
        return { count: 1 };
      },
    },
    auditLog: {
      create: async (args: AuditCreateArgs) => {
        audits.push(args.data ?? {});
        return { id: `audit-${audits.length}` };
      },
    },
  } as unknown as PrismaService;
  return { prisma, state, queries, updates, audits };
}

function fakeContext(req: Record<string, unknown>): ExecutionContext {
  return {
    getType: () => "http",
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

function fakeNext() {
  let calls = 0;
  const next: CallHandler = {
    handle: () => {
      calls += 1;
      return of("handler-result");
    },
  };
  return { next, calls: () => calls };
}

function request(path: string, user?: JwtUser): Record<string, unknown> {
  return user ? { user, originalUrl: path, path } : { originalUrl: path, path };
}

async function runIntercept(prisma: PrismaService, user: JwtUser | undefined, path: string) {
  const interceptor = new PrivilegedMfaInterceptor(prisma);
  const { next, calls } = fakeNext();
  const result = await interceptor.intercept(fakeContext(request(path, user)), next);
  return { result, nextCalls: calls() };
}

async function interceptOnce(user: JwtUser | undefined, path: string, row: UserRow) {
  const userId = user?.userId ?? "u-anonymous";
  const fake = fakePrisma(userId, row);
  const { result, nextCalls } = await runIntercept(fake.prisma, user, path);
  return { ...fake, result, nextCalls };
}

async function expectDenied(user: JwtUser | undefined, path: string, row: UserRow) {
  const userId = user?.userId ?? "u-anonymous";
  const fake = fakePrisma(userId, row);
  const { next, calls } = fakeNext();
  const interceptor = new PrivilegedMfaInterceptor(fake.prisma);
  await assert.rejects(
    () => interceptor.intercept(fakeContext(request(path, user)), next),
    (err: unknown) => {
      assert.ok(err instanceof UnauthorizedException, "expected UnauthorizedException");
      assert.equal(err.getStatus(), 401);
      assert.deepEqual(err.getResponse(), EXPECTED_MFA_PAYLOAD);
      return true;
    },
  );
  assert.equal(calls(), 0, "next.handle() must not run when MFA is required");
  return fake;
}

async function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void>) {
  const prev: Record<string, string | undefined> = {};
  for (const k of Object.keys(vars)) {
    prev[k] = process.env[k];
    const v = vars[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    await fn();
  } finally {
    for (const k of Object.keys(vars)) {
      const v = prev[k];
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

const ENV_KEYS = [
  "NODE_ENV",
  "KIORLY_ENV",
  "KIORLY_DEPLOY_TARGET",
  "AWS_EXECUTION_ENV",
  "AWS_REGION",
  "PRIVILEGED_MFA_ENFORCE",
  "PRIVILEGED_MFA_GRACE_DAYS",
  "PRIVILEGED_MFA_SMOKE_EMAILS",
] as const;
const savedEnv: Record<string, string | undefined> = {};
const BASELINE_ENV: Record<string, string | undefined> = {
  NODE_ENV: "test",
  KIORLY_ENV: "test",
  KIORLY_DEPLOY_TARGET: "local",
  AWS_EXECUTION_ENV: undefined,
  AWS_REGION: undefined,
  PRIVILEGED_MFA_ENFORCE: "on",
  PRIVILEGED_MFA_GRACE_DAYS: undefined,
  PRIVILEGED_MFA_SMOKE_EMAILS: undefined,
};
function applyEnv(vars: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

before(() => {
  for (const k of ENV_KEYS) savedEnv[k] = process.env[k];
  applyEnv(BASELINE_ENV);
});

beforeEach(() => {
  applyEnv(BASELINE_ENV);
  resetPrivilegedMfaAuditThrottleForTests();
});

after(() => {
  for (const k of ENV_KEYS) {
    const v = savedEnv[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe("SC-04 PrivilegedMfaInterceptor (runs after authentication)", () => {
  it("denies a privileged owner without MFA after recorded grace expiry with the same UnauthorizedException payload and audits the block", async () => {
    const fake = await expectDenied(OWNER, "/api/v1/billing/invoices", unenrolledOwner({ mfaGraceStartedAt: daysAgo(10) }));
    assert.equal(fake.queries.length, 1);
    assert.deepEqual(fake.queries[0], {
      where: { id: "u-owner", deletedAt: null },
      select: { mfaEnabled: true, isTenantOwner: true, mfaGraceStartedAt: true, tenantId: true },
    });
    assert.equal(fake.updates.length, 0, "an existing grace start must not be overwritten");
    assert.equal(fake.audits.length, 1);
    assert.equal(fake.audits[0].action, "auth.mfa_grace_expired_blocked");
    assert.equal(fake.audits[0].tenantId, "tenant-1");
    assert.equal(fake.audits[0].actorId, "u-owner");
    assert.equal(fake.audits[0].resource, "Auth");
    assert.equal(fake.audits[0].resourceId, "u-owner");
    assert.deepEqual(fake.audits[0].metadata, {
      mode: "on",
      graceDays: 7,
      graceStartedAt: fake.state.row!.mfaGraceStartedAt!.toISOString(),
      graceExpiredAt: new Date(fake.state.row!.mfaGraceStartedAt!.getTime() + 7 * DAY_MS).toISOString(),
      path: "/api/v1/billing/invoices",
      outcome: "BLOCKED_MFA_SETUP_REQUIRED",
    });
  });

  it("denies a role-privileged user without MFA after grace on non-billing routes too", async () => {
    const fake = await expectDenied(OWNER, "/api/v1/patients", unenrolledOwner({ isTenantOwner: false, mfaGraceStartedAt: daysAgo(10) }));
    assert.equal(fake.audits.length, 1);
    assert.equal(fake.audits[0].action, "auth.mfa_grace_expired_blocked");
  });

  it("denies a database tenant owner without MFA after grace even when the JWT omits isTenantOwner", async () => {
    const doctor = { ...NURSE, userId: "u-owner-in-db", email: "doctor@example.test" };
    await expectDenied(doctor, "/api/v1/assistant/context", {
      mfaEnabled: false,
      isTenantOwner: true,
      mfaGraceStartedAt: daysAgo(10),
      tenantId: "tenant-1",
    });
  });

  it("allows an MFA-enabled privileged user past grace without starting a grace window", async () => {
    const fake = await interceptOnce(OWNER, "/api/v1/billing/invoices", {
      mfaEnabled: true,
      isTenantOwner: true,
      mfaGraceStartedAt: null,
    });
    assert.equal(fake.nextCalls, 1);
    assert.equal(await firstValueFrom(fake.result), "handler-result");
    assert.equal(fake.queries.length, 1);
    assert.equal(fake.updates.length, 0);
    assert.equal(fake.audits.length, 0);
  });

  it("allows non-privileged users without MFA and never starts grace for them", async () => {
    const fake = await interceptOnce(NURSE, "/api/v1/patients", {
      mfaEnabled: false,
      isTenantOwner: false,
      mfaGraceStartedAt: null,
    });
    assert.equal(fake.nextCalls, 1);
    assert.equal(await firstValueFrom(fake.result), "handler-result");
    assert.equal(fake.updates.length, 0);
    assert.equal(fake.audits.length, 0);
  });

  it("records User.mfaGraceStartedAt once on the first affected privileged request, audits it, and allows access during grace", async () => {
    const fake = fakePrisma(OWNER.userId, unenrolledOwner());
    const first = await runIntercept(fake.prisma, OWNER, "/api/v1/assistant/context");
    assert.equal(first.nextCalls, 1);
    assert.equal(await firstValueFrom(first.result), "handler-result");

    assert.equal(fake.updates.length, 1);
    assert.deepEqual(fake.updates[0].where, { id: "u-owner", deletedAt: null, mfaGraceStartedAt: null });
    const startedAt = fake.updates[0].data?.mfaGraceStartedAt;
    assert.ok(startedAt instanceof Date, "grace start must be recorded as a Date");
    assert.ok(Math.abs(startedAt.getTime() - Date.now()) < 5000);
    assert.equal(fake.state.row!.mfaGraceStartedAt, startedAt);
    assert.equal(fake.audits.length, 1);
    assert.equal(fake.audits[0].action, "auth.mfa_grace_started");
    assert.equal(fake.audits[0].tenantId, "tenant-1");
    assert.equal(fake.audits[0].actorId, "u-owner");
    assert.deepEqual(fake.audits[0].metadata, {
      mode: "on",
      graceDays: 7,
      graceStartedAt: startedAt.toISOString(),
      path: "/api/v1/assistant/context",
      outcome: "GRACE_STARTED",
    });

    // Second affected request reuses the recorded start: no second write, no second start audit.
    const second = await runIntercept(fake.prisma, OWNER, "/api/v1/billing/invoices");
    assert.equal(second.nextCalls, 1);
    assert.equal(await firstValueFrom(second.result), "handler-result");
    assert.equal(fake.updates.length, 1);
    assert.equal(fake.audits.length, 1);
    assert.equal(fake.state.row!.mfaGraceStartedAt, startedAt);
  });

  it("lost conditional-update race adopts the winner's recorded start (expired start still blocks)", async () => {
    const row = { ...unenrolledOwner(), id: "u-owner" };
    const winnerStart = daysAgo(10);
    let updateCalls = 0;
    const audits: Array<Record<string, unknown>> = [];
    const prisma = {
      user: {
        findFirst: async (args: FindArgs) => {
          if (Object.keys(args.select ?? {}).join(",") === "mfaGraceStartedAt") return { mfaGraceStartedAt: row.mfaGraceStartedAt };
          return { ...row };
        },
        updateMany: async () => {
          updateCalls += 1;
          // Simulate another request winning: our conditional update affects 0 rows, the winner wrote this start.
          row.mfaGraceStartedAt = winnerStart;
          return { count: 0 };
        },
      },
      auditLog: {
        create: async (args: AuditCreateArgs) => {
          audits.push(args.data ?? {});
          return { id: `audit-${audits.length}` };
        },
      },
    } as unknown as PrismaService;
    const interceptor = new PrivilegedMfaInterceptor(prisma);
    const { next, calls } = fakeNext();
    await assert.rejects(
      () => interceptor.intercept(fakeContext(request("/api/v1/billing/invoices", OWNER)), next),
      (err: unknown) =>
        err instanceof UnauthorizedException &&
        (err.getResponse() as Record<string, unknown>).errorCode === "MFA_SETUP_REQUIRED",
    );
    assert.equal(calls(), 0);
    assert.equal(updateCalls, 1, "only the conditional claim is attempted; the winner's value is adopted");
    assert.equal(row.mfaGraceStartedAt, winnerStart);
    assert.deepEqual(
      audits.map((a) => a.action),
      ["auth.mfa_grace_expired_blocked"],
    );
  });

  it("respects the 7-day per-account grace window: allowed inside it, denied once expired (billing and non-billing)", async () => {
    const duringGrace = await interceptOnce(OWNER, "/api/v1/billing/invoices", unenrolledOwner({ mfaGraceStartedAt: daysAgo(6) }));
    assert.equal(duringGrace.nextCalls, 1, "billing stays allowed during grace");
    assert.equal(await firstValueFrom(duringGrace.result), "handler-result");
    assert.equal(duringGrace.updates.length, 0);
    assert.equal(duringGrace.audits.length, 0);

    const nearBoundary = await interceptOnce(OWNER, "/api/v1/patients", unenrolledOwner({ mfaGraceStartedAt: daysAgo(6.9) }));
    assert.equal(nearBoundary.nextCalls, 1, "non-billing allowed just inside the grace window");

    await expectDenied(OWNER, "/api/v1/billing/invoices", unenrolledOwner({ mfaGraceStartedAt: daysAgo(7) }));
    await expectDenied(OWNER, "/api/v1/patients", unenrolledOwner({ mfaGraceStartedAt: daysAgo(8) }));
  });

  it("honours PRIVILEGED_MFA_GRACE_DAYS (configurable, clamped) for expiry and audit metadata", async () => {
    await withEnv({ PRIVILEGED_MFA_GRACE_DAYS: "3" }, async () => {
      const inside = await interceptOnce(OWNER, "/api/v1/billing/invoices", unenrolledOwner({ mfaGraceStartedAt: daysAgo(2) }));
      assert.equal(inside.nextCalls, 1, "2 days old is inside a 3-day grace");
      const blocked = await expectDenied(OWNER, "/api/v1/billing/invoices", unenrolledOwner({ mfaGraceStartedAt: daysAgo(3) }));
      assert.equal(blocked.audits.length, 1);
      assert.equal((blocked.audits[0].metadata as Record<string, unknown>).graceDays, 3);
    });
    await withEnv({ PRIVILEGED_MFA_GRACE_DAYS: "999" }, async () => {
      const inside = await interceptOnce(OWNER, "/api/v1/patients", unenrolledOwner({ mfaGraceStartedAt: daysAgo(20) }));
      assert.equal(inside.nextCalls, 1, "grace days are clamped to 30, so 20 days old is still inside");
    });
    await withEnv({ PRIVILEGED_MFA_GRACE_DAYS: "0" }, async () => {
      resetPrivilegedMfaAuditThrottleForTests();
      const blocked = await expectDenied(OWNER, "/api/v1/patients", unenrolledOwner({ mfaGraceStartedAt: daysAgo(1) }));
      assert.equal((blocked.audits[0].metadata as Record<string, unknown>).graceDays, 1);
    });
  });

  it("grace mode starts and enforces the same per-account grace, recording mode=grace in audit metadata", async () => {
    await withEnv({ PRIVILEGED_MFA_ENFORCE: "grace" }, async () => {
      const started = await interceptOnce(OWNER, "/api/v1/assistant/context", unenrolledOwner());
      assert.equal(started.nextCalls, 1);
      assert.equal(started.updates.length, 1);
      assert.equal(started.audits[0].action, "auth.mfa_grace_started");
      assert.equal((started.audits[0].metadata as Record<string, unknown>).mode, "grace");

      const blocked = await expectDenied(OWNER, "/api/v1/assistant/context", unenrolledOwner({ mfaGraceStartedAt: daysAgo(10) }));
      assert.equal(blocked.audits[0].action, "auth.mfa_grace_expired_blocked");
      assert.equal((blocked.audits[0].metadata as Record<string, unknown>).mode, "grace");
    });
  });

  it("skips unauthenticated requests and auth/mfa exempt paths without querying or updating the user", async () => {
    const anonymous = await interceptOnce(undefined, "/api/v1/billing/invoices", null);
    assert.equal(anonymous.nextCalls, 1);
    assert.equal(anonymous.queries.length, 0);
    assert.equal(anonymous.updates.length, 0);

    for (const path of ["/api/v1/auth/me", "/api/v1/auth/me/avatar", "/api/v1/auth/mfa/setup", "/api/v1/auth/mfa/confirm", "/api/v1/auth/otp/request", "/api/v1/auth/otp/verify"]) {
      const exempt = await interceptOnce(OWNER, path, unenrolledOwner());
      assert.equal(exempt.nextCalls, 1, path);
      assert.equal(exempt.queries.length, 0, `${path} must not query the user`);
      assert.equal(exempt.updates.length, 0, `${path} must not start grace`);
      assert.equal(exempt.audits.length, 0, `${path} must not audit`);
    }

    // Also works when only the path field is populated (no originalUrl).
    const fake = fakePrisma(OWNER.userId, unenrolledOwner({ mfaGraceStartedAt: daysAgo(30) }));
    const { next, calls } = fakeNext();
    await new PrivilegedMfaInterceptor(fake.prisma).intercept(
      fakeContext({ user: OWNER, path: "/api/v1/auth/mfa/setup" }),
      next,
    );
    assert.equal(calls(), 1);
    assert.equal(fake.queries.length, 0);
  });

  it("is a no-op when enforcement is explicitly off, and for legacy false outside production-like deploys", async () => {
    for (const raw of ["off", "OFF", "false"]) {
      await withEnv({ ...BASELINE_ENV, PRIVILEGED_MFA_ENFORCE: raw }, async () => {
        const fake = await interceptOnce(OWNER, "/api/v1/billing/invoices", unenrolledOwner({ mfaGraceStartedAt: daysAgo(30) }));
        assert.equal(fake.nextCalls, 1, raw);
        assert.equal(fake.queries.length, 0, raw);
        assert.equal(fake.updates.length, 0, raw);
        assert.equal(fake.audits.length, 0, raw);
      });
    }
    // Explicit founder-only `off` is honoured even in a production-like deploy (and does not query).
    await withEnv(
      {
        NODE_ENV: "production",
        KIORLY_ENV: "production",
        KIORLY_DEPLOY_TARGET: "aws",
        AWS_REGION: "eu-central-1",
        PRIVILEGED_MFA_ENFORCE: "off",
      },
      async () => {
        const fake = await interceptOnce(OWNER, "/api/v1/assistant/context", unenrolledOwner({ mfaGraceStartedAt: daysAgo(30) }));
        assert.equal(fake.nextCalls, 1);
        assert.equal(fake.queries.length, 0);
      },
    );
  });

  it("legacy false in production-like still enforces (ignored boolean), while explicit on/grace do too", async () => {
    await withEnv(
      {
        NODE_ENV: "production",
        KIORLY_ENV: "production",
        KIORLY_DEPLOY_TARGET: "aws",
        AWS_REGION: "eu-central-1",
        PRIVILEGED_MFA_ENFORCE: "false",
      },
      async () => {
        const blocked = await expectDenied(OWNER, "/api/v1/assistant/context", unenrolledOwner({ mfaGraceStartedAt: daysAgo(10) }));
        assert.equal((blocked.audits[0].metadata as Record<string, unknown>).mode, "on");
        const started = await interceptOnce(OWNER, "/api/v1/assistant/context", unenrolledOwner());
        assert.equal(started.nextCalls, 1);
        assert.equal(started.updates.length, 1);
      },
    );
  });

  it("smoke allowlist: exact email match is allowed and audited without starting grace; same-domain admins are not exempt", async () => {
    await withEnv({ PRIVILEGED_MFA_SMOKE_EMAILS: " smoke@example.test , other@else.test " }, async () => {
      const smoke: JwtUser = { ...OWNER, userId: "u-smoke", email: "SMOKE@example.test" };
      const fake = await interceptOnce(smoke, "/api/v1/assistant/context", unenrolledOwner());
      assert.equal(fake.nextCalls, 1);
      assert.equal(await firstValueFrom(fake.result), "handler-result");
      assert.equal(fake.updates.length, 0, "the smoke exemption must not start a grace window");
      assert.equal(fake.state.row!.mfaGraceStartedAt, null);
      assert.equal(fake.audits.length, 1);
      assert.equal(fake.audits[0].action, "auth.mfa_smoke_exemption_used");
      assert.equal(fake.audits[0].actorId, "u-smoke");
      assert.equal(fake.audits[0].tenantId, "tenant-1");
      assert.deepEqual(fake.audits[0].metadata, {
        mode: "on",
        path: "/api/v1/assistant/context",
        reason: "explicit_smoke_allowlist",
        outcome: "ALLOWED_SMOKE_EXEMPTION",
      });

      // A real admin on the same domain is NOT exempt: past grace they are blocked as usual.
      const admin = await expectDenied(OWNER, "/api/v1/assistant/context", unenrolledOwner({ mfaGraceStartedAt: daysAgo(10) }));
      assert.equal(admin.audits[0].action, "auth.mfa_grace_expired_blocked");
      assert.ok(!admin.audits.some((a) => a.action === "auth.mfa_smoke_exemption_used"));
    });
  });

  it("smoke allowlist rejects wildcard/domain entries and never exempts by role", async () => {
    await withEnv({ PRIVILEGED_MFA_SMOKE_EMAILS: "*@example.test,@example.test,example.test" }, async () => {
      const blocked = await expectDenied(OWNER, "/api/v1/billing/invoices", unenrolledOwner({ mfaGraceStartedAt: daysAgo(10) }));
      assert.equal(blocked.audits[0].action, "auth.mfa_grace_expired_blocked");
      assert.ok(!blocked.audits.some((a) => a.action === "auth.mfa_smoke_exemption_used"));
    });
    await withEnv({ PRIVILEGED_MFA_SMOKE_EMAILS: undefined }, async () => {
      const started = await interceptOnce(OWNER, "/api/v1/assistant/context", unenrolledOwner());
      assert.equal(started.updates.length, 1, "without the allowlist a privileged account starts normal grace");
      assert.equal(started.audits[0].action, "auth.mfa_grace_started");
    });
  });

  it("route-alias bypass is not possible: traversal/encoded/prefix lookalikes are still enforced", async () => {
    for (const path of [
      "/api/v1/auth/me/../assistant/context",
      "/api/v1/auth/me/%2e%2e/assistant/context",
      "/api/v1/auth/mfa/../billing/invoices",
      "/api/v1/auth/mfa/%2e%2e/billing/invoices",
      "/api/v1/auth/otp/../assistant/context",
      "/api/v1/auth/me.evil/assistant/context",
      "/api/v1/auth/mfa-admin/assistant/context",
    ]) {
      resetPrivilegedMfaAuditThrottleForTests();
      const blocked = await expectDenied(OWNER, path, unenrolledOwner({ mfaGraceStartedAt: daysAgo(10) }));
      assert.equal(blocked.audits[0].action, "auth.mfa_grace_expired_blocked", path);
    }

    // originalUrl is the routing truth; a lookalike path field alone cannot exempt a traversal URL.
    const fake = fakePrisma(OWNER.userId, unenrolledOwner({ mfaGraceStartedAt: daysAgo(10) }));
    const { next, calls } = fakeNext();
    await assert.rejects(
      () =>
        new PrivilegedMfaInterceptor(fake.prisma).intercept(
          fakeContext({ user: OWNER, originalUrl: "/api/v1/auth/me/../assistant/context", path: "/api/v1/auth/me" }),
          next,
        ),
      (err: unknown) => err instanceof UnauthorizedException && err.getStatus() === 401,
    );
    assert.equal(calls(), 0);
  });

  it("keeps the legacy PrivilegedMfaGuard exported and delegates to the same policy", async () => {
    const fake = fakePrisma(OWNER.userId, unenrolledOwner({ mfaGraceStartedAt: daysAgo(10) }));
    const guard = new PrivilegedMfaGuard(fake.prisma);
    await assert.rejects(
      () => guard.canActivate(fakeContext(request("/api/v1/billing/invoices", OWNER))),
      (err: unknown) =>
        err instanceof UnauthorizedException &&
        JSON.stringify(err.getResponse()).includes("MFA_SETUP_REQUIRED"),
    );
    assert.equal(fake.audits[0].action, "auth.mfa_grace_expired_blocked");
  });

  it("audit failure is best-effort and never turns a valid request into a 500 or lockout", async () => {
    const fake = fakePrisma(OWNER.userId, unenrolledOwner());
    (fake.prisma as unknown as { auditLog: { create: () => Promise<never> } }).auditLog.create = async () => {
      throw new Error("audit sink down");
    };
    const first = await runIntercept(fake.prisma, OWNER, "/api/v1/assistant/context");
    assert.equal(first.nextCalls, 1, "grace start still allows even when the audit write fails");
    assert.equal(fake.updates.length, 1);
  });
});

describe("SC-04 global wiring", () => {
  it("AppModule registers PrivilegedMfaInterceptor as APP_INTERCEPTOR before WorkspaceGateInterceptor and no longer registers the guard as APP_GUARD", () => {
    const src = readFileSync(join(__dirname, "..", "app.module.ts"), "utf8");
    assert.match(
      src,
      /import\s*\{\s*PrivilegedMfaInterceptor\s*\}\s*from\s*["']\.\/auth\/privileged-mfa\.interceptor["']/,
    );
    assert.match(src, /\{\s*provide:\s*APP_INTERCEPTOR,\s*useClass:\s*PrivilegedMfaInterceptor\s*\}/);
    assert.match(src, /\{\s*provide:\s*APP_INTERCEPTOR,\s*useClass:\s*WorkspaceGateInterceptor\s*\}/);
    assert.doesNotMatch(
      src,
      /\{\s*provide:\s*APP_GUARD,\s*useClass:\s*PrivilegedMfaGuard\s*\}/,
      "PrivilegedMfaGuard must not be a global APP_GUARD (it runs before route-level JwtAuthGuard)",
    );
    assert.doesNotMatch(src, /PrivilegedMfaGuard/, "app.module.ts must not reference the legacy guard");
    const mfaIndex = src.indexOf("useClass: PrivilegedMfaInterceptor");
    const workspaceIndex = src.indexOf("useClass: WorkspaceGateInterceptor");
    assert.ok(mfaIndex >= 0 && workspaceIndex >= 0);
    assert.ok(
      mfaIndex < workspaceIndex,
      "MFA enforcement should run before WorkspaceGateInterceptor so it rejects before the workspace lookup",
    );
  });
});

// Runtime ordering probe: a route-level guard (like JwtAuthGuard) sets req.user, and the global
// interceptor must observe that user. If enforcement regresses to APP_GUARD it runs first, sees no
// user, and this route wrongly answers 200.
type ProbeRow = { mfaEnabled: boolean; isTenantOwner: boolean; mfaGraceStartedAt: Date | null; tenantId: string } | null;
let probeRow: ProbeRow = null;
let probeQueries = 0;
let probeUpdates = 0;
let probeAuditActions: string[] = [];
const probePrisma = {
  user: {
    findFirst: async () => {
      probeQueries += 1;
      return probeRow;
    },
    updateMany: async () => {
      probeUpdates += 1;
      if (probeRow && probeRow.mfaGraceStartedAt === null) {
        probeRow.mfaGraceStartedAt = new Date();
        return { count: 1 };
      }
      return { count: 0 };
    },
  },
  auditLog: {
    create: async (args: { data?: { action?: string } }) => {
      probeAuditActions.push(args.data?.action ?? "");
      return { id: "probe-audit" };
    },
  },
};

@Injectable()
class ProbeJwtAuthGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    ctx.switchToHttp().getRequest<{ user?: JwtUser }>().user = OWNER;
    return true;
  }
}

@Controller("billing")
class ProbeBillingController {
  @Get("invoices")
  @UseGuards(ProbeJwtAuthGuard)
  invoices() {
    return { ok: true };
  }
}

@Module({
  controllers: [ProbeBillingController],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: PrivilegedMfaInterceptor },
    { provide: PrismaService, useValue: probePrisma },
  ],
})
class OrderingProbeModule {}

describe("SC-04 runtime ordering and DI", () => {
  it("resolves PrivilegedMfaInterceptor with PrismaService and enforces after a route-level auth guard", async () => {
    probeRow = { mfaEnabled: false, isTenantOwner: true, mfaGraceStartedAt: daysAgo(10), tenantId: "tenant-1" };
    probeQueries = 0;
    probeUpdates = 0;
    probeAuditActions = [];
    const app = await NestFactory.create(OrderingProbeModule, { logger: false });
    app.setGlobalPrefix("api/v1");
    await app.listen(0, "127.0.0.1");
    try {
      const base = (await app.getUrl()).replace("[::1]", "127.0.0.1");

      const denied = await fetch(`${base}/api/v1/billing/invoices`);
      assert.equal(denied.status, 401);
      const body = (await denied.json()) as Record<string, unknown>;
      assert.equal(body.errorCode, "MFA_SETUP_REQUIRED");
      assert.equal(body.graceExpired, true);
      assert.equal(probeQueries, 1, "interceptor queried the user populated by the route guard");
      assert.deepEqual(probeAuditActions, ["auth.mfa_grace_expired_blocked"]);

      // Still after the route guard: a privileged user with a fresh grace start is allowed, and one
      // with no start has it recorded on first use (not bypassed before authentication).
      probeRow = { mfaEnabled: false, isTenantOwner: true, mfaGraceStartedAt: null, tenantId: "tenant-1" };
      const firstAllowed = await fetch(`${base}/api/v1/billing/invoices`);
      assert.equal(firstAllowed.status, 200);
      assert.deepEqual(await firstAllowed.json(), { ok: true });
      assert.equal(probeUpdates, 1, "first allowed request recorded the per-account grace start");
      assert.deepEqual(probeAuditActions, ["auth.mfa_grace_expired_blocked", "auth.mfa_grace_started"]);

      probeRow = { mfaEnabled: true, isTenantOwner: true, mfaGraceStartedAt: daysAgo(10), tenantId: "tenant-1" };
      const allowed = await fetch(`${base}/api/v1/billing/invoices`);
      assert.equal(allowed.status, 200);
      assert.deepEqual(await allowed.json(), { ok: true });
      assert.equal(probeQueries, 3);
    } finally {
      await app.close();
    }
  });
});
