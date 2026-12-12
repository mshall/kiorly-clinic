/**
 * KX-23 §05 Nurse / home-nursing plans.
 * Egypt launch pilot amounts (Agency / Agency Plus) also land as PlanPrice rows via
 * `ensurePlanCatalog` with Plan.visibility=PILOT (not on public Clinic cards).
 * NEEDS_HUMAN before widening beyond pilot orgs.
 */
export type NursePlanDef = {
  key: "NURSE_LITE" | "NURSE_PRO" | "NURSE_AGENCY" | "ENTERPRISE";
  nameEn: string;
  nameAr: string;
  audienceEn: string;
  priceStatus: "PROPOSED" | "PILOT";
  needsHuman: "NEEDS_HUMAN";
  priceMonthlyEgp: number | null;
  priceAnnualEquivalentEgp: number | null;
  unit: string;
  includedNurses: number | null;
  extraNurseMonthlyEgp: number | null;
  /** Minimum invoice incl. Kiorly fees for Lite (EGP 0 + fees, EGP 100 minimum invoice). */
  minimumInvoiceEgp: number | null;
  includesEn: string;
};

/** Home-visit safety / clinical core ships on every Nurse plan including Lite (P5). */
export const NURSE_SAFETY_IN_EVERY_PLAN = true;

export const NURSE_PLANS: readonly NursePlanDef[] = [
  {
    key: "NURSE_LITE",
    nameEn: "Nurse Lite",
    nameAr: "تمريض لايت",
    audienceEn: "Solo nurse starting out",
    priceStatus: "PROPOSED",
    needsHuman: "NEEDS_HUMAN",
    priceMonthlyEgp: 0,
    priceAnnualEquivalentEgp: 0,
    unit: "per nurse per month + Kiorly marketplace fees",
    includedNurses: 1,
    extraNurseMonthlyEgp: null,
    minimumInvoiceEgp: 100,
    includesEn: "Visits, records, vitals, MAR, safety, Kiorly listing (when allowed)",
  },
  {
    key: "NURSE_AGENCY",
    nameEn: "Agency",
    nameAr: "وكالة",
    audienceEn: "Home nursing agencies (pilot)",
    priceStatus: "PILOT",
    needsHuman: "NEEDS_HUMAN",
    priceMonthlyEgp: 999,
    priceAnnualEquivalentEgp: null,
    unit: "per agency per month",
    includedNurses: 10,
    extraNurseMonthlyEgp: null,
    minimumInvoiceEgp: null,
    includesEn: "Up to 10 active nurses / month, dispatch, team",
  },
  {
    key: "NURSE_PRO",
    nameEn: "Agency Plus",
    nameAr: "وكالة بلس",
    audienceEn: "Larger home-care agencies (pilot)",
    priceStatus: "PILOT",
    needsHuman: "NEEDS_HUMAN",
    priceMonthlyEgp: 1999,
    priceAnnualEquivalentEgp: null,
    unit: "per agency per month",
    includedNurses: 30,
    extraNurseMonthlyEgp: null,
    minimumInvoiceEgp: null,
    includesEn: "Up to 30 active nurses / month, dispatch, team, multi-branch",
  },
  {
    key: "ENTERPRISE",
    nameEn: "Enterprise",
    nameAr: "مؤسسات",
    audienceEn: "Large home-care operators",
    priceStatus: "PROPOSED",
    needsHuman: "NEEDS_HUMAN",
    priceMonthlyEgp: null,
    priceAnnualEquivalentEgp: null,
    unit: "custom / negotiated",
    includedNurses: null,
    extraNurseMonthlyEgp: null,
    minimumInvoiceEgp: null,
    includesEn: "Quoted by scope",
  },
];
