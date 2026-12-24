import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PatientAllergyCode } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { allergyMatchesIngredients } from "./allergy-ingredient-map";
import { resolveDrugIngredients, type ResolvedDrugIngredients } from "./drug-ingredient-resolver";
import { normalizeRxSeverity, severityRequiresOverride } from "./rx-safety-severity";
import { classifyProduct, overrideDenial, safetyV2Enabled, toAlertEventDraft, type ClinicianResponse } from "./clinical-alert-model";
import type { RxCheckItemInput, RxSafetyAlert, RxSafetyCheckResult } from "./rx-safety.types";

function ingredientKeyHit(ingredients: string[], key: string): boolean {
  const k = key.toLowerCase().trim();
  if (!k) return false;
  return ingredients.some((i) => i === k || i.includes(k) || k.includes(i));
}

function sharedIngredient(a: ResolvedDrugIngredients, b: ResolvedDrugIngredients): string | null {
  for (const t of a.ingredientNames) {
    if (b.ingredientNames.some((u) => u === t || u.includes(t) || t.includes(u))) return t;
  }
  return null;
}

@Injectable()
export class RxSafetyCheckService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Caller-facing guard for POST rx/check (AH-C6): a missing id and another organisation's id answer the SAME 404 through the tenant-scoped lookup,
   * and a malformed line is a 400, never an unhandled error. Internal callers of checkRx keep their own verified ids.
   */
  async assertCheckable(tenantId: string, patientId: unknown, items: unknown): Promise<void> {
    if (!Array.isArray(items) || items.some((i) => !i || typeof (i as { drugName?: unknown }).drugName !== "string")) throw new BadRequestException("Each item needs a drugName");
    const patient = typeof patientId === "string" && patientId ? await this.prisma.patient.findFirst({ where: { id: patientId, tenantId, deletedAt: null }, select: { id: true } }) : null;
    if (!patient) throw new NotFoundException("Patient not found");
  }

  async checkRx(tenantId: string, patientId: string, items: RxCheckItemInput[]): Promise<RxSafetyCheckResult> {
    const alerts: RxSafetyAlert[] = [];
    let hasUnverifiedItems = false;

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { marketId: true },
    });
    const marketId = tenant?.marketId ?? null;

    const resolved: ResolvedDrugIngredients[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i]!;
      const row = await resolveDrugIngredients(this.prisma, marketId, item.drugName, item.drugProductId);
      resolved.push(row);
      const unverified = !item.drugProductId && !row.matchedCatalog;
      if (unverified) {
        hasUnverifiedItems = true;
        alerts.push({
          kind: "unavailable",
          severity: "info",
          messageEn: `Safety check unavailable for "${item.drugName}" — link a catalog product for ingredient-level checks.`,
          messageAr: `فحص السلامة غير متاح لـ "${item.drugName}" — اختر منتجًا من الدليل الدوائي لفحص المادة الفعالة.`,
          requiresOverride: false,
          itemIndex: i,
        });
      }
    }

    const allergies = await this.prisma.patientAllergy.findMany({
      where: { tenantId, patientId },
      select: { code: true, otherComment: true },
    });

    for (let i = 0; i < resolved.length; i++) {
      const r = resolved[i]!;
      if (!r.matchedCatalog && !items[i]?.drugProductId) continue;
      for (const a of allergies) {
        if (allergyMatchesIngredients(a.code as PatientAllergyCode, r.ingredientNames, a.otherComment)) {
          const severity = a.code === PatientAllergyCode.CONTRAST_IODINE ? "major" : "contraindicated";
          alerts.push({
            kind: "allergy",
            severity,
            messageEn: `Patient allergy (${a.code}) conflicts with ingredients in ${items[i]!.drugName}.`,
            messageAr: `حساسية المريض (${a.code}) تتعارض مع المواد الفعالة في ${items[i]!.drugName}.`,
            requiresOverride: severityRequiresOverride(severity),
            itemIndex: i,
          });
        }
      }
    }

    const rules = await this.prisma.drugInteractionRule.findMany({
      where: { OR: [{ tenantId }, { tenantId: null }] },
    });

    for (let i = 0; i < resolved.length; i++) {
      for (let j = i + 1; j < resolved.length; j++) {
        if (!resolved[i]!.matchedCatalog || !resolved[j]!.matchedCatalog) continue;
        const dup = sharedIngredient(resolved[i]!, resolved[j]!);
        if (dup) {
          const severity = "moderate" as const;
          alerts.push({
            kind: "duplication",
            severity,
            messageEn: `Therapeutic duplication: both lines contain "${dup}" (${items[i]!.drugName} and ${items[j]!.drugName}).`,
            messageAr: `تكرار علاجي: كلا السطرين يحتويان على "${dup}" (${items[i]!.drugName} و ${items[j]!.drugName}).`,
            requiresOverride: severityRequiresOverride(severity),
            itemIndex: i,
            relatedItemIndex: j,
          });
        }
        for (const rule of rules) {
          const ingA = rule.ingredientA?.trim() || rule.drugA;
          const ingB = rule.ingredientB?.trim() || rule.drugB;
          const hit =
            (ingredientKeyHit(resolved[i]!.ingredientNames, ingA) &&
              ingredientKeyHit(resolved[j]!.ingredientNames, ingB)) ||
            (ingredientKeyHit(resolved[i]!.ingredientNames, ingB) &&
              ingredientKeyHit(resolved[j]!.ingredientNames, ingA));
          if (!hit) continue;
          const severity = normalizeRxSeverity(rule.severity);
          alerts.push({
            kind: "interaction",
            severity,
            messageEn: rule.messageEn,
            messageAr: rule.messageAr || rule.messageEn,
            requiresOverride: severityRequiresOverride(severity),
            itemIndex: i,
            relatedItemIndex: j,
            ruleId: rule.id,
          });
        }
      }
    }

    if (safetyV2Enabled()) await this.addProductStatusAlerts(items, alerts);
    const outcome: RxSafetyCheckResult["outcome"] = alerts.some((a) => a.hardStop)
      ? "BLOCKED"
      : hasUnverifiedItems
        ? "UNKNOWN"
        : alerts.length
          ? "ALERTS"
          : "NO_ALERTS_FOUND";
    return { alerts, hasUnverifiedItems, outcome };
  }

  /** WP3: public surface for callers outside the clinical module (keeps clinical-alert-model internal). */
  v2Enabled(): boolean {
    return safetyV2Enabled();
  }

  /** WP3: why a prescriber-response override of an ordinary soft alert is refused, or null when allowed. */
  softOverrideDenial(role: string, justification: string): string | null {
    return overrideDenial({ mode: "SOFT_ALERT", origin: "CLINICAL" }, role, justification);
  }

  /** WP3 (CS-01, PH-08): recalled or withdrawn catalogue products and non-ordinary classes are non-overridable hard stops; unknown class is UNKNOWN, not clear. */
  private async addProductStatusAlerts(items: RxCheckItemInput[], alerts: RxSafetyAlert[]): Promise<void> {
    for (let i = 0; i < items.length; i++) {
      const id = items[i]!.drugProductId;
      if (!id) continue;
      const p = await this.prisma.drugProduct.findUnique({
        where: { id },
        select: { recalledAt: true, recallReason: true, withdrawnAt: true, medicationClass: true, controlledSchedule: true },
      });
      if (!p) continue;
      const name = items[i]!.drugName;
      if (p.recalledAt || p.withdrawnAt) {
        alerts.push({
          kind: "recall", severity: "contraindicated", requiresOverride: false, hardStop: true, regulatory: true, itemIndex: i,
          messageEn: `${name} is ${p.recalledAt ? "recalled" : "withdrawn"}${p.recallReason ? `: ${p.recallReason}` : ""}. It cannot be prescribed.`,
          messageAr: `${name} ${p.recalledAt ? "تم سحبه من السوق (استدعاء)" : "تم سحبه"}. لا يمكن وصفه.`,
        });
      }
      const c = classifyProduct(p);
      if (c.known && !c.ordinary) {
        alerts.push({
          kind: "restricted", severity: "contraindicated", requiresOverride: false, hardStop: true, regulatory: true, itemIndex: i,
          messageEn: `${name} is classed ${c.cls}: not available through the ordinary digital prescription flow.`,
          messageAr: `${name} مصنف ${c.cls}: غير متاح عبر الوصفة الرقمية العادية.`,
        });
      } else if (!c.known) {
        alerts.push({
          kind: "unavailable", severity: "moderate", requiresOverride: false, itemIndex: i,
          messageEn: `The medication class of ${name} is not recorded in the catalogue. This is not a clear result; confirm it manually.`,
          messageAr: `تصنيف ${name} غير مسجل في الدليل. هذه ليست نتيجة سليمة؛ تأكد يدويًا.`,
        });
      }
    }
  }

  /** WP3 (CS-02/03): persist the alerts of a saved line as evidence. No-op when the flag is OFF. */
  async recordAlerts(
    tenantId: string, patientId: string, ctx: { encounterId: string; encounterMedicationId?: string | null },
    items: RxCheckItemInput[], alerts: RxSafetyAlert[],
  ): Promise<{ id: string; alert: RxSafetyAlert }[]> {
    if (!safetyV2Enabled()) return [];
    const out: { id: string; alert: RxSafetyAlert }[] = [];
    for (const a of alerts) {
      const d = toAlertEventDraft(a, items);
      const row = await this.prisma.clinicalAlertEvent.create({
        data: { tenantId, patientId, encounterId: ctx.encounterId, encounterMedicationId: ctx.encounterMedicationId ?? null, ...d },
      });
      out.push({ id: row.id, alert: a });
    }
    return out;
  }

  /** WP3 (CS-03): the clinician's response to one recorded alert. Hard and regulatory stops, and non-prescribers, are refused. */
  async recordResponse(
    tenantId: string, alertEventId: string, clinician: { id: string; role: string }, response: ClinicianResponse, justification: string,
  ) {
    const ev = await this.prisma.clinicalAlertEvent.findFirst({ where: { id: alertEventId, tenantId } });
    if (!ev) throw new Error("alert event not found");
    if (response === "OVERRIDE") {
      const denial = overrideDenial({ mode: ev.mode as "HARD_STOP" | "SOFT_ALERT", origin: ev.origin as "CLINICAL" | "REGULATORY" }, clinician.role, justification);
      if (denial) throw new Error(denial);
    }
    const resolutionStatus = response === "OVERRIDE" ? "OVERRIDDEN" : response === "ACCEPT_ALERT" ? "ACCEPTED" : response === "CHANGE_PRESCRIPTION" ? "PRESCRIPTION_CHANGED" : "CANCELLED";
    const [row] = await this.prisma.$transaction([
      this.prisma.clinicalOverride.create({
        data: { tenantId, alertEventId, clinicianId: clinician.id, clinicianRole: clinician.role, response, justification: justification.trim(), resolutionStatus },
      }),
      this.prisma.clinicalAlertEvent.update({ where: { id: alertEventId }, data: { resolutionStatus } }),
    ]);
    return row;
  }

  async assertSaveAllowed(
    tenantId: string,
    patientId: string,
    newItem: RxCheckItemInput,
    existingItems: RxCheckItemInput[],
    safetyOverrideReason?: string | null,
  ): Promise<RxSafetyCheckResult> {
    const items = [...existingItems, newItem];
    const result = await this.checkRx(tenantId, patientId, items);
    const blocking = result.alerts.filter((a) => a.requiresOverride);
    if (blocking.length > 0 && !safetyOverrideReason?.trim()) {
      return result;
    }
    return result;
  }
}