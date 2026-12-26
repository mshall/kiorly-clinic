/**
 * D-FIN-PERIOD-CLOSE-1 U2: resolve the four accounting flags (contracts 2.24.0, default ON) and the tenant guard setting,
 * then delegate the effective mode to the contracts helper `resolveAccountingGuardMode` (single source of truth).
 *
 * Flags are contracts product "all" flags (accounting.period_engine_v1, accounting.period_guard_shadow,
 * accounting.period_guard_enforce, accounting.reopen_workflow_v1), not clinic product flags. Absence of a row means the
 * contracts default ON. A global FeatureFlag row with enabled=false turns it off everywhere; a TenantFeatureFlag row
 * overrides the default per organisation (the existing flag storage, no new flags are created here). The tenant guard
 * setting lives on the newest ACTIVE AccountingPolicy row (guardMode, default SHADOW); ENFORCE must be set explicitly by
 * an operator for that tenant after a clean shadow run. This adapter never sets ENFORCE by itself.
 */
import type { Prisma } from "@prisma/client";
import { resolveAccountingGuardMode, type AccountingGuardMode } from "@kiorly/contracts";

export const ACCOUNTING_FLAG_KEYS = {
  engine: "accounting.period_engine_v1",
  shadow: "accounting.period_guard_shadow",
  enforce: "accounting.period_guard_enforce",
  reopenWorkflow: "accounting.reopen_workflow_v1",
} as const;

export type AccountingFlags = { engine: boolean; shadow: boolean; enforceFlag: boolean; reopenWorkflow: boolean };

export type AccountingFlagsDb = Pick<Prisma.TransactionClient, "featureFlag" | "tenantFeatureFlag" | "accountingPolicy">;

const KEYS = Object.values(ACCOUNTING_FLAG_KEYS);

/** Default ON (contracts 2.24.0). Global OFF wins; else a tenant row overrides; else ON. */
export async function readAccountingFlags(db: AccountingFlagsDb, tenantId: string): Promise<AccountingFlags> {
  const [globals, tenants] = await Promise.all([
    db.featureFlag.findMany({ where: { key: { in: KEYS } }, select: { key: true, enabled: true } }),
    db.tenantFeatureFlag.findMany({ where: { tenantId, key: { in: KEYS } }, select: { key: true, enabled: true } }),
  ]);
  const value = (key: string): boolean => {
    const g = globals.find((r) => r.key === key);
    if (g && g.enabled === false) return false;
    const t = tenants.find((r) => r.key === key);
    return t ? t.enabled : true;
  };
  return {
    engine: value(ACCOUNTING_FLAG_KEYS.engine),
    shadow: value(ACCOUNTING_FLAG_KEYS.shadow),
    enforceFlag: value(ACCOUNTING_FLAG_KEYS.enforce),
    reopenWorkflow: value(ACCOUNTING_FLAG_KEYS.reopenWorkflow),
  };
}

export async function isAccountingEngineEnabled(db: AccountingFlagsDb, tenantId: string): Promise<boolean> {
  return (await readAccountingFlags(db, tenantId)).engine;
}

/** Tenant guard setting from the newest ACTIVE policy; anything other than an explicit ENFORCE is treated as absent (SHADOW). */
export async function tenantGuardModeOf(db: AccountingFlagsDb, tenantId: string, ledgerId: string): Promise<"SHADOW" | "ENFORCE" | undefined> {
  const policy = await db.accountingPolicy.findFirst({
    where: { tenantId, ledgerId, status: "ACTIVE" },
    orderBy: { version: "desc" },
    select: { guardMode: true },
  });
  return policy?.guardMode === "ENFORCE" ? "ENFORCE" : undefined;
}

export type ResolvedGuardMode = { mode: AccountingGuardMode; flags: AccountingFlags; tenantGuardMode?: "SHADOW" | "ENFORCE" };

/** Effective guard mode, ONLY through resolveAccountingGuardMode (contracts 2.24.0). */
export async function resolveGuardModeFor(db: AccountingFlagsDb, tenantId: string, ledgerId: string): Promise<ResolvedGuardMode> {
  const [flags, tenantGuardMode] = await Promise.all([readAccountingFlags(db, tenantId), tenantGuardModeOf(db, tenantId, ledgerId)]);
  const mode = resolveAccountingGuardMode({
    engine: flags.engine,
    shadow: flags.shadow,
    enforceFlag: flags.enforceFlag,
    ...(tenantGuardMode ? { tenantGuardMode } : {}),
  });
  return { mode, flags, ...(tenantGuardMode ? { tenantGuardMode } : {}) };
}

/** Pure wrapper for tests and callers that already loaded the values. */
export function effectiveGuardMode(flags: AccountingFlags, tenantGuardMode?: "SHADOW" | "ENFORCE"): AccountingGuardMode {
  return resolveAccountingGuardMode({
    engine: flags.engine,
    shadow: flags.shadow,
    enforceFlag: flags.enforceFlag,
    ...(tenantGuardMode ? { tenantGuardMode } : {}),
  });
}

export const DEFAULT_ACCOUNTING_FLAGS: AccountingFlags = { engine: true, shadow: true, enforceFlag: true, reopenWorkflow: true };
