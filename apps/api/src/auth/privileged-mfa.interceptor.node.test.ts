import "reflect-metadata";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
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

const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

type UserRow = { mfaEnabled: boolean; createdAt: Date; isTenantOwner: boolean } | null;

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

function fakePrisma(getRow: () => UserRow) {
  const queries: Array<{ where?: unknown; select?: unknown }> = [];
  const prisma = {
    user: {
      findFirst: async (args: { where?: unknown; select?: unknown }) => {
        queries.push(args);
        return getRow();
      },
    },
  } as unknown as PrismaService;
  return { prisma, queries };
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

function request(path: string, user?: JwtUser) {
  return user ? { user, originalUrl: path, path } : { originalUrl: path, path };
}

async function interceptOnce(user: JwtUser | undefined, path: string, row: UserRow) {
  const { prisma, queries } = fakePrisma(() => row);
  const interceptor = new PrivilegedMfaInterceptor(prisma);
  const { next, calls } = fakeNext();
  const result = await interceptor.intercept(fakeContext(request(path, user)), next);
  return { result, nextCalls: calls(), queries };
}

async function expectDenied(user: JwtUser | undefined, path: string, row: UserRow) {
  const { prisma, queries } = fakePrisma(() => row);
  const interceptor = new PrivilegedMfaInterceptor(prisma);
  const { next, calls } = fakeNext();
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
  return queries;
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

const prevEnforce = process.env.PRIVILEGED_MFA_ENFORCE;

before(() => {
  process.env.PRIVILEGED_MFA_ENFORCE = "true";
});

after(() => {
  if (prevEnforce === undefined) delete process.env.PRIVILEGED_MFA_ENFORCE;
  else process.env.PRIVILEGED_MFA_ENFORCE = prevEnforce;
});

describe("SC-04 PrivilegedMfaInterceptor (runs after authentication)", () => {
  it("denies a privileged owner without MFA past grace on billing with the same UnauthorizedException payload", async () => {
    const queries = await expectDenied(OWNER, "/api/v1/billing/invoices", {
      mfaEnabled: false,
      createdAt: daysAgo(10),
      isTenantOwner: true,
    });
    assert.equal(queries.length, 1);
    assert.deepEqual(queries[0], {
      where: { id: "u-owner", deletedAt: null },
      select: { mfaEnabled: true, createdAt: true, isTenantOwner: true },
    });
  });

  it("denies a role-privileged user without MFA past grace on non-billing routes too", async () => {
    await expectDenied(OWNER, "/api/v1/patients", {
      mfaEnabled: false,
      createdAt: daysAgo(10),
      isTenantOwner: false,
    });
  });

  it("allows an MFA-enabled privileged user past grace", async () => {
    const { result, nextCalls, queries } = await interceptOnce(OWNER, "/api/v1/billing/invoices", {
      mfaEnabled: true,
      createdAt: daysAgo(30),
      isTenantOwner: true,
    });
    assert.equal(nextCalls, 1);
    assert.equal(await firstValueFrom(result), "handler-result");
    assert.equal(queries.length, 1);
  });

  it("allows non-privileged users without MFA past grace", async () => {
    const { result, nextCalls } = await interceptOnce(NURSE, "/api/v1/patients", {
      mfaEnabled: false,
      createdAt: daysAgo(30),
      isTenantOwner: false,
    });
    assert.equal(nextCalls, 1);
    assert.equal(await firstValueFrom(result), "handler-result");
  });

  it("respects the 7-day grace window: allowed inside it, denied once expired (billing and non-billing)", async () => {
    const duringGrace = await interceptOnce(OWNER, "/api/v1/billing/invoices", {
      mfaEnabled: false,
      createdAt: daysAgo(6),
      isTenantOwner: true,
    });
    assert.equal(duringGrace.nextCalls, 1, "billing stays allowed during grace");
    assert.equal(await firstValueFrom(duringGrace.result), "handler-result");

    const nearBoundary = await interceptOnce(OWNER, "/api/v1/patients", {
      mfaEnabled: false,
      createdAt: daysAgo(6.9),
      isTenantOwner: true,
    });
    assert.equal(nearBoundary.nextCalls, 1, "non-billing allowed just inside the grace window");

    await expectDenied(OWNER, "/api/v1/billing/invoices", {
      mfaEnabled: false,
      createdAt: daysAgo(7),
      isTenantOwner: true,
    });
    await expectDenied(OWNER, "/api/v1/patients", {
      mfaEnabled: false,
      createdAt: daysAgo(8),
      isTenantOwner: true,
    });
  });

  it("skips unauthenticated requests and auth/mfa exempt paths without querying the user", async () => {
    const anonymous = await interceptOnce(undefined, "/api/v1/billing/invoices", null);
    assert.equal(anonymous.nextCalls, 1);
    assert.equal(anonymous.queries.length, 0);

    for (const path of ["/api/v1/auth/me", "/api/v1/auth/mfa/setup", "/api/v1/auth/otp/verify"]) {
      const exempt = await interceptOnce(OWNER, path, {
        mfaEnabled: false,
        createdAt: daysAgo(30),
        isTenantOwner: true,
      });
      assert.equal(exempt.nextCalls, 1, path);
      assert.equal(exempt.queries.length, 0, `${path} must not query the user`);
    }
  });

  it("is a no-op when privileged MFA enforcement is disabled (local/test default)", async () => {
    await withEnv({ KIORLY_ENV: "test", PRIVILEGED_MFA_ENFORCE: "false" }, async () => {
      const { nextCalls, queries } = await interceptOnce(OWNER, "/api/v1/billing/invoices", {
        mfaEnabled: false,
        createdAt: daysAgo(30),
        isTenantOwner: true,
      });
      assert.equal(nextCalls, 1);
      assert.equal(queries.length, 0);
    });
  });

  it("keeps the legacy PrivilegedMfaGuard exported and delegates to the same policy", async () => {
    const { prisma } = fakePrisma(() => ({
      mfaEnabled: false,
      createdAt: daysAgo(10),
      isTenantOwner: true,
    }));
    const guard = new PrivilegedMfaGuard(prisma);
    await assert.rejects(
      () => guard.canActivate(fakeContext(request("/api/v1/billing/invoices", OWNER))),
      (err: unknown) =>
        err instanceof UnauthorizedException &&
        JSON.stringify(err.getResponse()).includes("MFA_SETUP_REQUIRED"),
    );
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
let probeRow: UserRow = null;
let probeQueries = 0;
const probePrisma = {
  user: {
    findFirst: async () => {
      probeQueries += 1;
      return probeRow;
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
    probeRow = { mfaEnabled: false, createdAt: daysAgo(10), isTenantOwner: true };
    probeQueries = 0;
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

      probeRow = { mfaEnabled: true, createdAt: daysAgo(10), isTenantOwner: true };
      const allowed = await fetch(`${base}/api/v1/billing/invoices`);
      assert.equal(allowed.status, 200);
      assert.deepEqual(await allowed.json(), { ok: true });
      assert.equal(probeQueries, 2);
    } finally {
      await app.close();
    }
  });
});
