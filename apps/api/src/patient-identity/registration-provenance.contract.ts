import { PATIENT_IDENTITY_VERSION } from "@kiorly/patient-identity";

export type RegistrationSource = "STAFF" | "QUICK_BOOK" | "EMERGENCY" | "MARKETPLACE" | "KIOREX_IMPORT" | "BULK_IMPORT" | "PLATFORM_ADMIN";

/** V4.3 §21 — spread into the data of every new chart: the path that created it and the registration policy in force. */
export const registrationProvenance = (source: RegistrationSource) => ({ registrationSource: source, registrationPolicyVersion: PATIENT_IDENTITY_VERSION });
