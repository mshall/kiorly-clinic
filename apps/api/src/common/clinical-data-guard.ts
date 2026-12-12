import type { Prisma } from "@prisma/client";

/**
 * A patient created by an import may only be rolled back while nothing clinical or financial hangs off it: every relation below must be empty.
 * Shared by the onboarding import rollback and the Kiorly import rollback, so neither can delete signed records (lab or radiology snapshots,
 * prescriptions) by cascade. Founder-approved safety fix, 4 Dec 2026.
 */
export const PATIENT_HAS_NO_CLINICAL_DATA = {
  encounters: { none: {} }, appointments: { none: {} }, operations: { none: {} }, documents: { none: {} }, invoices: { none: {} }, supportTickets: { none: {} },
  allergies: { none: {} }, clinicalLetters: { none: {} }, activeProblems: { none: {} }, clinicalPhotos: { none: {} }, waitlistEntries: { none: {} }, appointmentSeries: { none: {} },
  clinicalOrders: { none: {} }, radiologyReferrals: { none: {} }, dentalChartTeeth: { none: {} }, servicePackages: { none: {} }, billingPayments: { none: {} },
  satisfactionSurveys: { none: {} }, kiorexCommissionCharges: { none: {} }, externalLabOrders: { none: {} }, externalLabClaimCodes: { none: {} },
  familyLinksFrom: { none: {} }, familyLinksTo: { none: {} },
} as const satisfies Prisma.PatientWhereInput;

/** A visit may only be rolled back while nothing signed was added to it: no prescription snapshot, lab or radiology order, amendment or clinical letter. */
export const ENCOUNTER_HAS_NO_SIGNED_RECORDS = {
  prescriptionSnapshots: { none: {} }, clinicalOrders: { none: {} }, amendments: { none: {} }, clinicalLetters: { none: {} },
} as const satisfies Prisma.EncounterWhereInput;
