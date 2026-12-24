import { MODE_POLICIES, type CaptureMode } from "@kiorly/document-capture";

/**
 * Which SDK capture mode each Clinic web document section uses (DC-10 slice 1, coordinator decision of 26 Dec 2026).
 * Paper documents (lab report, prescription, consent form, operation report) use a paper-document mode. Anything that is, or may be, a clinical image
 * (radiology, wound, dermatology, dental, aesthetics, DICOM) uses CLINICAL_ORIGINAL: kept exactly as captured. A section that does not clearly fit
 * (the free "Other" type, an unselected row, an unknown operation type) defaults to CLINICAL_ORIGINAL, the safe side.
 */
const PAPER_DOCUMENT_MODE_BY_CATEGORY: Readonly<Record<string, CaptureMode>> = {
  LAB_RESULTS: "DOCUMENT_SCAN",
  PRESCRIPTION: "PRESCRIPTION_SCAN",
  CONSENT: "CONSENT_DOCUMENT",
  OPERATION_REPORT: "DOCUMENT_SCAN",
};

export const DEFAULT_CLINICAL_MODE: CaptureMode = "CLINICAL_ORIGINAL";

export function captureModeForDocumentCategory(category: string | null | undefined): CaptureMode {
  if (!category) return DEFAULT_CLINICAL_MODE;
  return Object.prototype.hasOwnProperty.call(PAPER_DOCUMENT_MODE_BY_CATEGORY, category) ? PAPER_DOCUMENT_MODE_BY_CATEGORY[category] : DEFAULT_CLINICAL_MODE;
}

/** True only for modes where the SDK policy allows transformations at all (paper documents). */
export function isPaperDocumentMode(mode: CaptureMode): boolean {
  return MODE_POLICIES[mode].transformsAllowed;
}

/**
 * Whether the Clinic-local post step (`enhanceCameraCaptureFile`: 25 MB cap re-encode, HEIC fallback) may run. Paper-document modes only, and never for
 * modes that keep the original alongside (consent forms, historical records): those go up as captured. Clinical originals always bypass it.
 */
export function shouldApplyClinicEnhance(mode: CaptureMode): boolean {
  const p = MODE_POLICIES[mode];
  return p.transformsAllowed && !p.retainOriginalAlongside;
}
