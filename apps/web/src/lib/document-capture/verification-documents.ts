import type { CaptureMode } from "@kiorly/document-capture";

/**
 * CW-12 (clinician verification): SDK import mode per verification document kind.
 * Credential paper documents (syndicate card, certificates, licences) are identity-class paper documents (ID_DOCUMENT). Photographs of a person
 * (profile photo, selfie holding the national ID) are kept exactly as captured (CLINICAL_ORIGINAL, images only). An unknown kind is ambiguous and
 * therefore a generic import with no transformation at all.
 */
const MODE_BY_KIND: Readonly<Record<string, CaptureMode>> = {
  SYNDICATE_CARD: "ID_DOCUMENT",
  SPECIALTY_CERTIFICATE: "ID_DOCUMENT",
  CLINIC_LICENCE: "ID_DOCUMENT",
  MOH_LICENCE: "ID_DOCUMENT",
  CRIMINAL_RECORD_CERT: "ID_DOCUMENT",
  PROFILE_PHOTO: "CLINICAL_ORIGINAL",
  ID_SELFIE: "CLINICAL_ORIGINAL",
};

export function importModeForVerificationDocument(kind: string | null | undefined): CaptureMode {
  if (!kind) return "GENERIC_FILE_IMPORT";
  return Object.prototype.hasOwnProperty.call(MODE_BY_KIND, kind) ? MODE_BY_KIND[kind] : "GENERIC_FILE_IMPORT";
}

/** Accept list of the previous control (kill-switch path). */
export const VERIFICATION_LEGACY_ACCEPT = "application/pdf,image/jpeg,image/png,image/webp";
