/** Object namespace under `uploads/<kind>/` locally or `<kind>/` prefix in S3. */
export type UploadKind =
  | "encounters"
  | "expenses"
  | "employees"
  | "patients"
  | "operations"
  | "users"
  | "clinics"
  | "revenue"
  | "kiorly-payments"
  | "clinicians"
  | "marketplace-profiles"
  | "imports"
  /** Wave 2 (S26 for Nurse and Physio): wound photos, doctor-order photos, exercise images and videos. Keys from the shared engines objectKey: no patient data. */
  | "clinical-media"
  /** W364 DC-07: Document Capture uploads (chunks and final parts). Keys are `<tenantId>/...` with no file names. */
  | "document-capture";
