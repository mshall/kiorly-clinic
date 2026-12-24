import { UserRole } from "@prisma/client";

/**
 * DC-07 (W364): server-side classification of the Document Capture SDK modes. The SDK contract (`@kiorly/document-capture`, modes.ts) is the source of the
 * names; this file is the API's own copy of the policy so the server never trusts the client's idea of a mode.
 *
 * Two classes:
 *  - CAPTURE route (this module): paper-document modes plus GENERIC_FILE_IMPORT. Bytes are stored AS RECEIVED (this module never transforms a byte); the
 *    SDK may already have applied document transformations on the device, which the sidecar records.
 *  - ORIGINAL_FIDELITY: clinical originals, Aesthetics originals, calibrated 3D inputs and DICOM. Refused here with 422 and a pointer to the route that stores
 *    them byte-identical. Nothing in this module (and no document processing job) ever touches those bytes.
 */
export const DOCUMENT_CAPTURE_MODES = ["DOCUMENT_SCAN", "PRESCRIPTION_SCAN", "ID_DOCUMENT", "INSURANCE_DOCUMENT", "FINANCIAL_DOCUMENT", "CONSENT_DOCUMENT", "HISTORICAL_RECORD", "GENERIC_FILE_IMPORT"] as const;
export const ORIGINAL_FIDELITY_MODES = ["CLINICAL_ORIGINAL", "AESTHETICS_ORIGINAL", "CALIBRATED_3D_CAPTURE", "DICOM_ORIGINAL"] as const;
export const ALL_CAPTURE_MODES = [...DOCUMENT_CAPTURE_MODES, ...ORIGINAL_FIDELITY_MODES] as const;

export type DocumentCaptureMode = (typeof DOCUMENT_CAPTURE_MODES)[number];
export type OriginalFidelityMode = (typeof ORIGINAL_FIDELITY_MODES)[number];
export type CaptureMode = (typeof ALL_CAPTURE_MODES)[number];

export const isDocumentCaptureMode = (v: unknown): v is DocumentCaptureMode => typeof v === "string" && (DOCUMENT_CAPTURE_MODES as readonly string[]).includes(v);
export const isOriginalFidelityMode = (v: unknown): v is OriginalFidelityMode => typeof v === "string" && (ORIGINAL_FIDELITY_MODES as readonly string[]).includes(v);

/** The routes that own byte-identical storage. Generic names on purpose: they point at an owner, not at an internal mechanism. */
export type OriginalRoute = "CLINICAL_MEDIA" | "IMAGING_DICOM" | "OWNER_PIPELINE";
export const ORIGINAL_ROUTE_FOR: Readonly<Record<OriginalFidelityMode, OriginalRoute>> = Object.freeze({
  CLINICAL_ORIGINAL: "CLINICAL_MEDIA",
  DICOM_ORIGINAL: "IMAGING_DICOM",
  AESTHETICS_ORIGINAL: "OWNER_PIPELINE",
  CALIBRATED_3D_CAPTURE: "OWNER_PIPELINE",
});

export type RetentionClass = "STANDARD" | "LEGAL_OR_HISTORICAL";
export interface DocumentModePolicy {
  readonly mode: DocumentCaptureMode;
  /** The SDK may report document transformations in the sidecar. GENERIC_FILE_IMPORT is never touched by the SDK, so it may report none. */
  readonly transformsDeclarable: boolean;
  /** CONSENT and HISTORICAL: the SDK also uploads the untouched original as a second part (role ORIGINAL_AS_CAPTURED). */
  readonly originalPartExpected: boolean;
  readonly retentionClass: RetentionClass;
  /** Roles allowed to upload this mode (the practice owner is always allowed). */
  readonly writerRoles: ReadonlySet<UserRole>;
}

const FRONT_AND_CLINICAL: UserRole[] = [UserRole.PHYSICIAN, UserRole.NURSE, UserRole.CLINIC_ASSISTANT, UserRole.RECEPTIONIST, UserRole.CALL_CENTER, UserRole.CLINIC_ADMIN, UserRole.GROUP_ADMIN, UserRole.GROUP_SUPERVISOR, UserRole.BRANCH_MANAGER];
const FINANCE: UserRole[] = [UserRole.FINANCE_OFFICER, UserRole.RECEPTIONIST, UserRole.CLINIC_ADMIN, UserRole.GROUP_ADMIN, UserRole.BRANCH_MANAGER];
const WITH_HR: UserRole[] = [...FRONT_AND_CLINICAL, UserRole.HR_OFFICER, UserRole.FINANCE_OFFICER];

const policy = (mode: DocumentCaptureMode, writers: UserRole[], o: Partial<Pick<DocumentModePolicy, "transformsDeclarable" | "originalPartExpected" | "retentionClass">> = {}): DocumentModePolicy => ({
  mode,
  transformsDeclarable: true,
  originalPartExpected: false,
  retentionClass: "STANDARD",
  writerRoles: new Set(writers),
  ...o,
});

export const DOCUMENT_MODE_POLICIES: Readonly<Record<DocumentCaptureMode, DocumentModePolicy>> = Object.freeze({
  DOCUMENT_SCAN: policy("DOCUMENT_SCAN", WITH_HR),
  PRESCRIPTION_SCAN: policy("PRESCRIPTION_SCAN", FRONT_AND_CLINICAL),
  ID_DOCUMENT: policy("ID_DOCUMENT", WITH_HR),
  INSURANCE_DOCUMENT: policy("INSURANCE_DOCUMENT", [...FRONT_AND_CLINICAL, UserRole.FINANCE_OFFICER]),
  FINANCIAL_DOCUMENT: policy("FINANCIAL_DOCUMENT", FINANCE),
  CONSENT_DOCUMENT: policy("CONSENT_DOCUMENT", FRONT_AND_CLINICAL, { originalPartExpected: true, retentionClass: "LEGAL_OR_HISTORICAL" }),
  HISTORICAL_RECORD: policy("HISTORICAL_RECORD", FRONT_AND_CLINICAL, { originalPartExpected: true, retentionClass: "LEGAL_OR_HISTORICAL" }),
  GENERIC_FILE_IMPORT: policy("GENERIC_FILE_IMPORT", WITH_HR, { transformsDeclarable: false }),
});

/** Roles that may read, revoke and delete any capture of their organisation (besides its creator). */
export const CAPTURE_MANAGER_ROLES: ReadonlySet<UserRole> = new Set([UserRole.CLINIC_ADMIN, UserRole.GROUP_ADMIN, UserRole.BRANCH_MANAGER]);
/** Roles that may read a patient-bound capture of their organisation (care and front desk). */
export const PATIENT_CAPTURE_READER_ROLES: ReadonlySet<UserRole> = new Set([UserRole.PHYSICIAN, UserRole.NURSE, UserRole.CLINIC_ASSISTANT, UserRole.RECEPTIONIST, UserRole.CLINIC_ADMIN, UserRole.GROUP_ADMIN, UserRole.GROUP_SUPERVISOR, UserRole.BRANCH_MANAGER]);

export const CAPTURE_MIME_ALLOWLIST = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export type CaptureMime = (typeof CAPTURE_MIME_ALLOWLIST)[number];

export const TRANSFORM_OPERATIONS = ["CROP", "PERSPECTIVE_CORRECT", "ROTATE", "DEWARP", "ENHANCE_CONTRAST", "BINARISE", "DENOISE", "SHADOW_REMOVE", "RESIZE", "RECOMPRESS", "FORMAT_CONVERT", "PDF_ASSEMBLE", "METADATA_STRIP", "REDACT"] as const;
export const ADAPTER_IDS = ["ios-visionkit", "android-mlkit", "huawei-hms", "harmony-docscan", "web"] as const;
export const COMPRESSION_PROFILES = ["NONE", "DOCUMENT_STANDARD", "DOCUMENT_SMALL"] as const;
export const PART_ROLES = ["DELIVERY_COPY", "ORIGINAL_AS_CAPTURED"] as const;
export type PartRole = (typeof PART_ROLES)[number];

export interface CaptureLimits {
  /** Largest single part (one page image or one PDF). */
  readonly maxPartBytes: number;
  /** Parts in one upload (pages plus retained originals). */
  readonly maxParts: number;
  readonly maxTotalBytes: number;
  readonly maxPdfPages: number;
  /** Decompression-bomb guard for images: width x height. */
  readonly maxPixels: number;
  readonly maxDimension: number;
  readonly minChunkBytes: number;
  readonly maxChunkBytes: number;
  readonly maxChunksPerPart: number;
  /** An OPEN upload is abandoned (chunks deleted) after this long without completing. */
  readonly openUploadTtlMs: number;
}

/** Per-part cap, equal to the clinical media DOCUMENT route cap. Owned here so this module imports nothing private from `clinical`; a test asserts the two stay equal. */
export const DOCUMENT_ROUTE_LIMIT_BYTES = 10 * 1024 * 1024;

export const DEFAULT_CAPTURE_LIMITS: CaptureLimits = Object.freeze({
  maxPartBytes: DOCUMENT_ROUTE_LIMIT_BYTES,
  maxParts: 100,
  maxTotalBytes: 100 * 1024 * 1024,
  maxPdfPages: 100,
  maxPixels: 80_000_000,
  maxDimension: 20_000,
  minChunkBytes: 64 * 1024,
  maxChunkBytes: 8 * 1024 * 1024,
  maxChunksPerPart: 1000,
  openUploadTtlMs: 24 * 60 * 60 * 1000,
});

/** Operators may only tighten some limits through the environment, never raise them past the compiled ceiling. */
export function captureLimitsFromEnv(env: NodeJS.ProcessEnv = process.env): CaptureLimits {
  const lower = (v: string | undefined, d: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), d) : d; };
  const d = DEFAULT_CAPTURE_LIMITS;
  return {
    ...d,
    maxPartBytes: lower(env.DOCUMENT_CAPTURE_MAX_PART_BYTES, d.maxPartBytes),
    maxTotalBytes: lower(env.DOCUMENT_CAPTURE_MAX_TOTAL_BYTES, d.maxTotalBytes),
    maxPdfPages: lower(env.DOCUMENT_CAPTURE_MAX_PDF_PAGES, d.maxPdfPages),
    maxPixels: lower(env.DOCUMENT_CAPTURE_MAX_PIXELS, d.maxPixels),
  };
}

/** Public catalogue for GET /document-capture/modes (no tenant data). */
export function modeCatalogue() {
  return {
    contract: "kiorly.document-capture.upload/1",
    modes: [
      ...DOCUMENT_CAPTURE_MODES.map((m) => ({ mode: m, route: "CAPTURE" as const, transformsDeclarable: DOCUMENT_MODE_POLICIES[m].transformsDeclarable, originalPartExpected: DOCUMENT_MODE_POLICIES[m].originalPartExpected, retentionClass: DOCUMENT_MODE_POLICIES[m].retentionClass })),
      ...ORIGINAL_FIDELITY_MODES.map((m) => ({ mode: m, route: "ORIGINAL_FIDELITY" as const, originalRoute: ORIGINAL_ROUTE_FOR[m], acceptedHere: false as const })),
    ],
    mimeAllowlist: CAPTURE_MIME_ALLOWLIST,
    limits: { ...DEFAULT_CAPTURE_LIMITS },
  };
}
