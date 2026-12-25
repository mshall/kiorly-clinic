import type { CaptureLocale, CaptureMode } from "@kiorly/document-capture";
import type { ImportFilesResult } from "./import-files";

/**
 * DC-10 slices 3 and 4: the Clinic web paper-document slots that still used a raw file input (CW-05, CW-07, CW-09, CW-10, CW-13, CW-14, CW-15).
 *
 * Each slot has one SDK import mode. Paper documents use their paper mode (ID, insurance, financial, lab, prescription). Radiology and any unknown
 * slot import with no transformation at all (ambiguous = original, any file type). Clinical photographs (MAR, wounds, patient photo) are NOT slots:
 * they keep their raw camera inputs and stay exempt in the fitness allowlist.
 */
export type ClinicDocumentSlot =
  | "PRESCRIPTION_DRAFT"
  | "ENCOUNTER_LAB"
  | "ENCOUNTER_RADIOLOGY"
  | "ENCOUNTER_PRESCRIPTION"
  | "INSURANCE_CARD"
  | "NATIONAL_ID"
  | "EMPLOYEE_ID"
  | "EXPENSE_PROOF"
  | "PAYMENT_RECEIPT"
  | "PAYMENT_PROOF"
  | "ORDER_RESULT_LAB"
  | "ORDER_RESULT_IMAGING";

const MODE_BY_SLOT: Readonly<Record<ClinicDocumentSlot, CaptureMode>> = {
  PRESCRIPTION_DRAFT: "PRESCRIPTION_SCAN",
  ENCOUNTER_LAB: "DOCUMENT_SCAN",
  ENCOUNTER_RADIOLOGY: "GENERIC_FILE_IMPORT",
  ENCOUNTER_PRESCRIPTION: "PRESCRIPTION_SCAN",
  INSURANCE_CARD: "INSURANCE_DOCUMENT",
  NATIONAL_ID: "ID_DOCUMENT",
  EMPLOYEE_ID: "ID_DOCUMENT",
  EXPENSE_PROOF: "FINANCIAL_DOCUMENT",
  PAYMENT_RECEIPT: "FINANCIAL_DOCUMENT",
  PAYMENT_PROOF: "FINANCIAL_DOCUMENT",
  ORDER_RESULT_LAB: "DOCUMENT_SCAN",
  ORDER_RESULT_IMAGING: "GENERIC_FILE_IMPORT",
};

const ENCOUNTER_ACCEPT = "application/pdf,image/*,text/plain";
const ID_ACCEPT = "application/pdf,image/*";
/** Accept list of the control each slot replaced (kill-switch path, `VITE_DOCUMENT_CAPTURE_SDK=0`). */
const LEGACY_ACCEPT_BY_SLOT: Readonly<Record<ClinicDocumentSlot, string>> = {
  PRESCRIPTION_DRAFT: ENCOUNTER_ACCEPT,
  ENCOUNTER_LAB: ENCOUNTER_ACCEPT,
  ENCOUNTER_RADIOLOGY: ENCOUNTER_ACCEPT,
  ENCOUNTER_PRESCRIPTION: ENCOUNTER_ACCEPT,
  INSURANCE_CARD: "image/jpeg,image/png,image/webp",
  NATIONAL_ID: ID_ACCEPT,
  EMPLOYEE_ID: ID_ACCEPT,
  EXPENSE_PROOF: ".pdf,application/pdf,image/jpeg,image/png,image/gif,image/webp",
  PAYMENT_RECEIPT: "image/jpeg,image/png,image/webp,application/pdf",
  PAYMENT_PROOF: ID_ACCEPT,
  ORDER_RESULT_LAB: "application/pdf",
  ORDER_RESULT_IMAGING: "application/pdf",
};

const isSlot = (s: unknown): s is ClinicDocumentSlot => typeof s === "string" && Object.prototype.hasOwnProperty.call(MODE_BY_SLOT, s);

export function importModeForSlot(slot: ClinicDocumentSlot | null | undefined): CaptureMode {
  return isSlot(slot) ? MODE_BY_SLOT[slot] : "GENERIC_FILE_IMPORT";
}

export function legacyAcceptForSlot(slot: ClinicDocumentSlot): string {
  return LEGACY_ACCEPT_BY_SLOT[slot];
}

export type SlotPickOutcome =
  | { status: "files"; files: File[] }
  | { status: "cancelled" }
  | { status: "tooLarge" }
  | { status: "error"; message: string };

export type SlotPickRequest = {
  slot: ClinicDocumentSlot;
  multiple: boolean;
  locale: CaptureLocale;
  /** Per-file size limit of the screen (for example the 15 MB expense proof rule). Over the limit rejects the whole pick. */
  maxBytes?: number;
  pick: (req: { mode: CaptureMode; multiple: boolean; locale: CaptureLocale; legacyAccept: string }) => Promise<ImportFilesResult>;
  errorText: (locale: CaptureLocale, code: string | null) => string;
};

/**
 * Runs one chooser for a slot. Never throws and never logs: a failure is a translated message, a cancel is silent.
 * Call it inside the click handler so the chooser opens inside the user gesture.
 */
export async function runSlotPick(req: SlotPickRequest): Promise<SlotPickOutcome> {
  let result: ImportFilesResult;
  try {
    result = await req.pick({ mode: importModeForSlot(req.slot), multiple: req.multiple, locale: req.locale, legacyAccept: legacyAcceptForSlot(req.slot) });
  } catch {
    return { status: "error", message: req.errorText(req.locale, "INTERNAL") };
  }
  if (!result.ok) return result.cancelled ? { status: "cancelled" } : { status: "error", message: req.errorText(req.locale, result.code) };
  if (req.maxBytes !== undefined && result.files.some((f) => f.size > req.maxBytes!)) return { status: "tooLarge" };
  return { status: "files", files: result.files };
}
