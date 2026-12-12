import { Injectable } from "@nestjs/common";
import { providers } from "@kiorly/engines";
import { PrismaService } from "../prisma/prisma.service";

/**
 * The Clinic's ONE provider host (shared `@kiorly/engines` ProviderHost): idempotency, circuit breaker, retry and an audit row for every outbound provider call.
 * Everything is OFF by default: a family runs only when its own flag `PROVIDER_<FAMILY>_ENABLED=true` is set, and without a row in `provider_settings` the
 * family is SIMULATED (deterministic fixture, never reaches a vendor, results are stamped SIMULATED). No real provider is configured by this code, no secret is read here.
 * All adapters are FIXTURE_TESTED only (never verified against a real provider).
 */
export const PROVIDER_FAMILIES = ["malware", "insurance", "nid", "push", "maps"] as const;
export type ProviderFamilyKey = (typeof PROVIDER_FAMILIES)[number];

/** Engine family id -> the Clinic flag key. */
const FLAG_KEY: Record<string, ProviderFamilyKey> = { malware_scan: "malware", insurance: "insurance", identity_nid: "nid", push: "push", maps: "maps" };
export const providerFamilyEnabled = (family: string, env: NodeJS.ProcessEnv = process.env): boolean => {
  const key = FLAG_KEY[family] ?? family; // accepts the engine family id or the short key
  return (PROVIDER_FAMILIES as readonly string[]).includes(key) && env[`PROVIDER_${key.toUpperCase()}_ENABLED`] === "true"; // unknown families are always OFF
};

const WRITES = /^\s*(insert|update|delete|create|alter)/i;
const RETURNS = /returning|^\s*(select|with)/i;

/** Runs `fn` in one transaction with the organisation id set as `app.org_id` (the setting the engine's RLS reference uses). */
export function tenantSqlFor(prisma: PrismaService): providers.TenantSql {
  return (orgId, fn) =>
    prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("select set_config('app.org_id', $1, true)", orgId);
      const sql: providers.Sql = async (text, params = []) => {
        if (WRITES.test(text) && !RETURNS.test(text)) return { rows: [], rowCount: await tx.$executeRawUnsafe(text, ...params) };
        const rows = (await tx.$queryRawUnsafe(text, ...params)) as any[];
        return { rows, rowCount: rows.length };
      };
      return fn(sql);
    });
}

export function providerEnvironment(env: NodeJS.ProcessEnv = process.env): providers.Environment {
  const e = env.KIORLY_ENV ?? env.DEPLOY_ENV;
  if (e === "test" || e === "staging" || e === "prod" || e === "dev") return e;
  return env.NODE_ENV === "production" ? "prod" : "dev";
}

@Injectable()
export class ClinicProviderHost {
  readonly host: providers.ProviderHost;
  constructor(prisma: PrismaService) {
    const t = tenantSqlFor(prisma);
    this.host = new providers.ProviderHost({
      tenantSql: t,
      environment: providerEnvironment(),
      resolveConfig: providers.pgConfigStore(t, async (_org, family) => providerFamilyEnabled(family)),
      secrets: new providers.EnvSecrets(process.env),
      env: process.env,
      http: providers.makeFetchTransport(fetch),
    });
  }
  enabled(family: ProviderFamilyKey): boolean {
    return providerFamilyEnabled(family);
  }
}
