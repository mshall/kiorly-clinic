/**
 * D-FIN-PERIOD-CLOSE-1 U2: Clinic adapter for the fail-closed country policy registry (design section 12, A-17).
 * Every country/statutory parameter is a CountryAccountingPolicy row that starts EMPTY and UNVALIDATED. The engine owns the rules:
 * emptyCountryPolicy, validateCountryEntry, isCountryRuleActive, reportLabel. No legal, tax, fiscal-year, deadline, retention or
 * rounding value is invented here, not even as a default. A rule that needs an unvalidated value stays INACTIVE; reports stay
 * NON_STATUTORY ("internal management report") until a qualified accountant enters a value WITH an evidence reference.
 */
import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { accountingPeriod } from "@kiorly/engines";
import { PrismaService } from "../../../prisma/prisma.service";

export type CountryEntryInput = {
  value: unknown | null;
  status: "UNVALIDATED" | "VALIDATED";
  validatedBy?: string | null;
  evidenceRef?: string | null;
  validFrom?: string | null;
};

export const INTERNAL_MANAGEMENT_REPORT_LABEL = "internal management report";

@Injectable()
export class CountryAccountingPolicyService {
  constructor(private readonly prisma: PrismaService) {}

  /** Create the empty UNVALIDATED rows for a country on first use. Never writes a value. */
  async ensureEmpty(tenantId: string, countryCode: string) {
    const cc = countryCode.trim().toUpperCase();
    const existing = await this.prisma.countryAccountingPolicy.findMany({ where: { tenantId, countryCode: cc } });
    const have = new Set(existing.map((r) => r.parameter));
    for (const parameter of accountingPeriod.COUNTRY_PARAMETERS) {
      if (have.has(parameter)) continue;
      await this.prisma.countryAccountingPolicy.create({
        data: { tenantId, countryCode: cc, parameter, valueJson: Prisma.JsonNull, status: "UNVALIDATED", validatedBy: null, evidenceRef: null, validFrom: null },
      });
    }
    return this.get(tenantId, cc);
  }

  /** The engine-shaped registry for one country; a parameter row that does not exist yet is still empty and UNVALIDATED. */
  async get(tenantId: string, countryCode: string): Promise<accountingPeriod.CountryAccountingPolicy> {
    const cc = countryCode.trim().toUpperCase();
    const base = accountingPeriod.emptyCountryPolicy(cc);
    const rows = await this.prisma.countryAccountingPolicy.findMany({ where: { tenantId, countryCode: cc } });
    for (const r of rows) {
      const parameter = r.parameter as accountingPeriod.CountryParameterId;
      if (!(parameter in base.parameters)) continue;
      base.parameters[parameter] = {
        value: r.valueJson === null || r.valueJson === undefined ? null : (r.valueJson as unknown),
        status: r.status === "VALIDATED" ? "VALIDATED" : "UNVALIDATED",
        validatedBy: r.validatedBy,
        evidenceRef: r.evidenceRef,
        validFrom: r.validFrom,
      };
    }
    return base;
  }

  /** Enter or clear one parameter. A VALIDATED entry without a value, validator, evidence reference or validFrom is refused. */
  async saveEntry(
    tenantId: string,
    countryCode: string,
    parameter: string,
    entry: CountryEntryInput,
  ): Promise<{ ok: true; policy: accountingPeriod.CountryAccountingPolicy } | { ok: false; code: string }> {
    if (!(accountingPeriod.COUNTRY_PARAMETERS as readonly string[]).includes(parameter)) return { ok: false, code: "UNKNOWN_PARAMETER" };
    const candidate: accountingPeriod.CountryParameter = {
      value: entry.value ?? null,
      status: entry.status === "VALIDATED" ? "VALIDATED" : "UNVALIDATED",
      validatedBy: entry.validatedBy ?? null,
      evidenceRef: entry.evidenceRef ?? null,
      validFrom: entry.validFrom ?? null,
    };
    const check = accountingPeriod.validateCountryEntry(parameter, candidate);
    if (!check.ok) return { ok: false, code: check.code };
    const cc = countryCode.trim().toUpperCase();
    const data = {
      valueJson: (candidate.value ?? Prisma.JsonNull) as Prisma.InputJsonValue | typeof Prisma.JsonNull,
      status: candidate.status,
      validatedBy: candidate.validatedBy,
      evidenceRef: candidate.evidenceRef,
      validFrom: candidate.validFrom,
    };
    await this.prisma.countryAccountingPolicy.upsert({
      where: { tenantId_countryCode_parameter: { tenantId, countryCode: cc, parameter } },
      create: { tenantId, countryCode: cc, parameter, ...data },
      update: data,
    });
    return { ok: true, policy: await this.get(tenantId, cc) };
  }

  async isRuleActive(tenantId: string, countryCode: string, parameter: accountingPeriod.CountryParameterId, todayLocal: string): Promise<boolean> {
    const policy = await this.get(tenantId, countryCode);
    return accountingPeriod.isCountryRuleActive(policy, parameter, todayLocal);
  }

  /** STATUTORY only when every relied-on parameter is validated and in force; otherwise NON_STATUTORY (label the report as internal management report). */
  async reportLabel(tenantId: string, countryCode: string, usedParameters: readonly accountingPeriod.CountryParameterId[], todayLocal: string): Promise<"STATUTORY" | "NON_STATUTORY"> {
    const policy = await this.get(tenantId, countryCode);
    const label = accountingPeriod.reportLabel(policy, usedParameters, todayLocal);
    return usedParameters.length === 0 ? "NON_STATUTORY" : label;
  }
}
