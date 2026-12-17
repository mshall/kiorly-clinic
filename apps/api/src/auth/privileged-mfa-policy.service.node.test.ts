import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { PrismaService } from "../prisma/prisma.service";
import { PrivilegedMfaPolicyService } from "./privileged-mfa-policy.service";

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

const PROD_ENV: Record<string, string | undefined> = {
  NODE_ENV: "production",
  KIORLY_ENV: "production",
  KIORLY_DEPLOY_TARGET: "aws",
  AWS_EXECUTION_ENV: undefined,
  AWS_REGION: "eu-central-1",
  PRIVILEGED_MFA_ENFORCE: undefined,
  PRIVILEGED_MFA_GRACE_DAYS: undefined,
  PRIVILEGED_MFA_SMOKE_EMAILS: undefined,
};

function applyEnv(vars: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

const savedEnv: Record<string, string | undefined> = {};
before(() => {
  for (const k of ENV_KEYS) savedEnv[k] = process.env[k];
});
beforeEach(() => applyEnv(PROD_ENV));
after(() => {
  for (const k of ENV_KEYS) {
    const v = savedEnv[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

function fakePrisma(hasTenant = true) {
  const audits: Array<Record<string, unknown>> = [];
  const prisma = {
    tenant: {
      findFirst: async () => (hasTenant ? { id: "tenant-1" } : null),
    },
    auditLog: {
      create: async (args: { data?: Record<string, unknown> }) => {
        audits.push(args.data ?? {});
        return { id: `audit-${audits.length}` };
      },
    },
  } as unknown as PrismaService;
  return { prisma, audits };
}

describe("SC-04 PrivilegedMfaPolicyService startup audit", () => {
  it("audits legacy PRIVILEGED_MFA_ENFORCE=false as ignored in production-like deploys (enforcement stays on)", async () => {
    applyEnv({ ...PROD_ENV, PRIVILEGED_MFA_ENFORCE: "false" });
    const fake = fakePrisma();
    await new PrivilegedMfaPolicyService(fake.prisma).onModuleInit();
    assert.equal(fake.audits.length, 1);
    assert.equal(fake.audits[0].action, "PRIVILEGED_MFA_DISABLE_IGNORED");
    assert.equal(fake.audits[0].resource, "platform.security");
    assert.equal(fake.audits[0].tenantId, "tenant-1");
    assert.equal((fake.audits[0].metadata as Record<string, unknown>).mode, "on");
  });

  it("audits explicit founder-only off in production-like deploys as PRIVILEGED_MFA_DISABLED_EXPLICIT", async () => {
    applyEnv({ ...PROD_ENV, PRIVILEGED_MFA_ENFORCE: "off" });
    const fake = fakePrisma();
    await new PrivilegedMfaPolicyService(fake.prisma).onModuleInit();
    assert.equal(fake.audits.length, 1);
    assert.equal(fake.audits[0].action, "PRIVILEGED_MFA_DISABLED_EXPLICIT");
    assert.equal((fake.audits[0].metadata as Record<string, unknown>).mode, "off");
  });

  it("writes no startup audit for normal on/grace/unset or local false", async () => {
    for (const value of ["on", "grace", undefined]) {
      applyEnv({ ...PROD_ENV, PRIVILEGED_MFA_ENFORCE: value });
      const fake = fakePrisma();
      await new PrivilegedMfaPolicyService(fake.prisma).onModuleInit();
      assert.equal(fake.audits.length, 0, String(value));
    }
    applyEnv({ ...PROD_ENV, NODE_ENV: "development", KIORLY_ENV: "development", KIORLY_DEPLOY_TARGET: "local", PRIVILEGED_MFA_ENFORCE: "false" });
    const local = fakePrisma();
    await new PrivilegedMfaPolicyService(local.prisma).onModuleInit();
    assert.equal(local.audits.length, 0);
  });

  it("does not throw when no tenant exists or the audit write fails", async () => {
    applyEnv({ ...PROD_ENV, PRIVILEGED_MFA_ENFORCE: "false" });
    await new PrivilegedMfaPolicyService(fakePrisma(false).prisma).onModuleInit();
    const failing = {
      tenant: { findFirst: async () => ({ id: "tenant-1" }) },
      auditLog: { create: async () => { throw new Error("audit down"); } },
    } as unknown as PrismaService;
    await new PrivilegedMfaPolicyService(failing).onModuleInit();
  });
});
