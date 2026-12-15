/**
 * TEMPORARY_FACADE (ADR-211): catalog reads for Clinic Nest only.
 * File connector SDK/adapters were quarantined under `_quarantine/connector-sdk-duplicate/` —
 * canonical copies live in mshall/kiorly-migration-hub. Do not re-add SDK implementations here.
 * Egyptian market backlog entries are UNTESTED; never claim false "supported".
 */

export type ExtractionMethod =
  | "API"
  | "DB"
  | "FILE"
  | "BACKUP"
  | "REPORT"
  | "DESKTOP_RPA"
  | "BROWSER_RPA"
  | "OCR"
  | "HL7"
  | "FHIR"
  | "DICOM";

export type CatalogStatus =
  | "AVAILABLE"
  | "EXTRACTION_READY"
  | "ASSESSMENT_REQUIRED"
  | "IN_DEVELOPMENT"
  | "UNTESTED"
  | "UNSUPPORTED"
  | "DEPRECATED";

export type MhConnectorCatalogEntry = {
  id: string;
  vendor: string;
  productName: string;
  productVersion: string;
  connectorVersion: string;
  verticals: string[];
  extractionMethod: ExtractionMethod;
  status: CatalogStatus;
  capabilities: string[];
  limitations: string[];
  market?: "EG" | "GLOBAL";
  notesEn: string;
};

/** Reuses Switch-class generic extractors as AVAILABLE; proprietary EG names stay UNTESTED. */
export const MH_CONNECTOR_CATALOG: readonly MhConnectorCatalogEntry[] = [
  {
    id: "mh-csv-utf8",
    vendor: "Kiorly",
    productName: "CSV UTF-8",
    productVersion: "*",
    connectorVersion: "1.0.0",
    verticals: ["CLINIC", "PHARMACY", "DENTAL", "LAB", "RADIOLOGY", "NURSING"],
    extractionMethod: "FILE",
    status: "EXTRACTION_READY",
    capabilities: ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT", "MAPPING_TEMPLATE", "ESTIMATE"],
    limitations: [
      "Requires customer-provided export",
      "EXTRACTION_READY only — not end-to-end materialization/reconciliation",
    ],
    market: "GLOBAL",
    notesEn:
      "SDK adapter mh-csv-utf8 with fixture extractSnapshot + checksums. Extends ON-05 ImportJob. No claim of third-party product support.",
  },
  {
    id: "mh-xlsx-basic",
    vendor: "Kiorly",
    productName: "XLSX basic (OOXML via fflate)",
    productVersion: "*",
    connectorVersion: "1.0.0",
    verticals: ["CLINIC", "PHARMACY", "DENTAL", "LAB", "RADIOLOGY", "NURSING"],
    extractionMethod: "FILE",
    status: "EXTRACTION_READY",
    capabilities: ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT", "MAPPING_TEMPLATE", "ESTIMATE"],
    limitations: [
      "First sheet only; formulas not evaluated",
      "EXTRACTION_READY only — not end-to-end materialization/reconciliation",
    ],
    market: "GLOBAL",
    notesEn:
      "SDK adapter mh-xlsx-basic parses OOXML with existing fflate dep (no SheetJS). Fixture-proven extract only.",
  },
  {
    id: "mh-json-records",
    vendor: "Kiorly",
    productName: "JSON records export",
    productVersion: "*",
    connectorVersion: "1.0.0",
    verticals: ["CLINIC", "PHARMACY", "LAB"],
    extractionMethod: "FILE",
    status: "EXTRACTION_READY",
    capabilities: ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT", "MAPPING_TEMPLATE", "ESTIMATE"],
    limitations: [
      "Customer-provided dumps only",
      "EXTRACTION_READY only — not end-to-end materialization/reconciliation",
    ],
    market: "GLOBAL",
    notesEn: "SDK adapter mh-json-records with fixture extractSnapshot + checksums. Customer-authorized JSON dumps only.",
  },
  {
    id: "mh-json-export",
    vendor: "Kiorly",
    productName: "JSON vendor export (legacy catalog id)",
    productVersion: "*",
    connectorVersion: "1.0.0",
    verticals: ["CLINIC", "PHARMACY", "LAB"],
    extractionMethod: "FILE",
    status: "EXTRACTION_READY",
    capabilities: ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT"],
    limitations: ["Prefer mh-json-records SDK adapter id", "Customer-provided dumps only"],
    market: "GLOBAL",
    notesEn: "Alias retained for Switch-era catalog id; use mh-json-records for SDK conformance.",
  },
  {
    id: "mh-postgres-readonly",
    vendor: "Kiorly",
    productName: "PostgreSQL read-only",
    productVersion: "*",
    connectorVersion: "0.9.0",
    verticals: ["CLINIC", "PHARMACY", "MULTI_BRANCH"],
    extractionMethod: "DB",
    status: "ASSESSMENT_REQUIRED",
    capabilities: ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT", "INCREMENTAL"],
    limitations: ["Requires lawful read-only credentials"],
    market: "GLOBAL",
    notesEn: "Never bypass competitor auth.",
  },
  {
    id: "mh-mysql-readonly",
    vendor: "Kiorly",
    productName: "MySQL read-only",
    productVersion: "*",
    connectorVersion: "0.9.0",
    verticals: ["CLINIC", "PHARMACY", "DENTAL"],
    extractionMethod: "DB",
    status: "ASSESSMENT_REQUIRED",
    capabilities: ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT"],
    limitations: ["Lawful access only"],
    market: "GLOBAL",
    notesEn: "Requires documented customer authorization.",
  },
  {
    id: "mh-mssql-readonly",
    vendor: "Kiorly",
    productName: "SQL Server read-only",
    productVersion: "*",
    connectorVersion: "0.8.0",
    verticals: ["CLINIC", "LAB", "RADIOLOGY"],
    extractionMethod: "DB",
    status: "ASSESSMENT_REQUIRED",
    capabilities: ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT"],
    limitations: ["Lawful access only"],
    market: "GLOBAL",
    notesEn: "Common for legacy desktop HIS.",
  },
  {
    id: "mh-sqlite-backup",
    vendor: "Kiorly",
    productName: "SQLite backup file",
    productVersion: "*",
    connectorVersion: "0.8.0",
    verticals: ["CLINIC", "DENTAL", "PHARMACY"],
    extractionMethod: "BACKUP",
    status: "ASSESSMENT_REQUIRED",
    capabilities: ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT"],
    limitations: ["Malware scan + checksum required"],
    market: "GLOBAL",
    notesEn: "Customer-provided backup only.",
  },
  {
    id: "mh-fhir-r4",
    vendor: "Kiorly",
    productName: "FHIR R4 bundle",
    productVersion: "R4",
    connectorVersion: "0.7.0",
    verticals: ["CLINIC", "LAB", "RADIOLOGY"],
    extractionMethod: "FHIR",
    status: "ASSESSMENT_REQUIRED",
    capabilities: ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT", "CLINICAL"],
    limitations: ["Jurisdiction and partner certification may block production"],
    market: "GLOBAL",
    notesEn: "Where applicable; not universally certified.",
  },
  {
    id: "mh-hl7-v2",
    vendor: "Kiorly",
    productName: "HL7 v2 message archive",
    productVersion: "2.x",
    connectorVersion: "0.5.0",
    verticals: ["CLINIC", "LAB"],
    extractionMethod: "HL7",
    status: "IN_DEVELOPMENT",
    capabilities: ["READ_ONLY_EXTRACT"],
    limitations: ["Message semantics vary by vendor"],
    market: "GLOBAL",
    notesEn: "Archive import only; not a live interface claim.",
  },
  {
    id: "mh-dicom-metadata",
    vendor: "Kiorly",
    productName: "DICOM metadata",
    productVersion: "*",
    connectorVersion: "0.6.0",
    verticals: ["RADIOLOGY"],
    extractionMethod: "DICOM",
    status: "ASSESSMENT_REQUIRED",
    capabilities: ["READ_ONLY_EXTRACT", "ATTACHMENTS"],
    limitations: ["Does not alter diagnostic images"],
    market: "GLOBAL",
    notesEn: "Metadata extract only.",
  },
  {
    id: "mh-api-generic",
    vendor: "Kiorly",
    productName: "Official vendor API",
    productVersion: "*",
    connectorVersion: "0.4.0",
    verticals: ["CLINIC", "PHARMACY", "LAB", "RADIOLOGY", "DENTAL"],
    extractionMethod: "API",
    status: "ASSESSMENT_REQUIRED",
    capabilities: ["READ_ONLY_EXTRACT", "INCREMENTAL"],
    limitations: ["Requires official API credentials from customer"],
    market: "GLOBAL",
    notesEn: "Per-vendor certification required before PRODUCTION.",
  },
  {
    id: "mh-report-pdf-ocr",
    vendor: "Kiorly",
    productName: "Printed report OCR",
    productVersion: "*",
    connectorVersion: "0.3.0",
    verticals: ["CLINIC", "LAB"],
    extractionMethod: "OCR",
    status: "IN_DEVELOPMENT",
    capabilities: ["READ_ONLY_EXTRACT"],
    limitations: ["Low confidence; quarantine required"],
    market: "GLOBAL",
    notesEn: "Never invent clinical values from OCR gaps.",
  },
  {
    id: "mh-desktop-rpa-readonly",
    vendor: "Kiorly",
    productName: "Desktop agent read-only export",
    productVersion: "*",
    connectorVersion: "0.2.0",
    verticals: ["CLINIC", "PHARMACY", "DENTAL"],
    extractionMethod: "DESKTOP_RPA",
    status: "IN_DEVELOPMENT",
    capabilities: ["READ_ONLY_EXTRACT"],
    limitations: ["No remote shell; enrollment required; customer-attended"],
    market: "GLOBAL",
    notesEn: "Capability contract only in Wave 0–1; no Windows binary shipped.",
  },
  {
    id: "mh-browser-rpa-readonly",
    vendor: "Kiorly",
    productName: "Browser-assisted export",
    productVersion: "*",
    connectorVersion: "0.2.0",
    verticals: ["CLINIC", "PHARMACY"],
    extractionMethod: "BROWSER_RPA",
    status: "IN_DEVELOPMENT",
    capabilities: ["READ_ONLY_EXTRACT"],
    limitations: ["Customer-attended; no credential theft"],
    market: "GLOBAL",
    notesEn: "Assisted export under customer control.",
  },
  // Egyptian market backlog — UNTESTED; do not claim supported.
  {
    id: "mh-eg-clinic-desktop-a",
    vendor: "EG-market-backlog",
    productName: "Common Egyptian clinic desktop HIS (generic)",
    productVersion: "unknown",
    connectorVersion: "0.0.0",
    verticals: ["CLINIC"],
    extractionMethod: "DESKTOP_RPA",
    status: "UNTESTED",
    capabilities: [],
    limitations: ["Not tested; assessment required; no support claim"],
    market: "EG",
    notesEn: "Backlog placeholder. Status UNTESTED — never advertise as supported.",
  },
  {
    id: "mh-eg-pharmacy-pos-a",
    vendor: "EG-market-backlog",
    productName: "Common Egyptian pharmacy POS (generic)",
    productVersion: "unknown",
    connectorVersion: "0.0.0",
    verticals: ["PHARMACY"],
    extractionMethod: "DB",
    status: "UNTESTED",
    capabilities: [],
    limitations: ["Not tested; assessment required; no support claim"],
    market: "EG",
    notesEn: "Backlog placeholder. Status UNTESTED — never advertise as supported.",
  },
  {
    id: "mh-eg-lab-lis-a",
    vendor: "EG-market-backlog",
    productName: "Common Egyptian lab LIS (generic)",
    productVersion: "unknown",
    connectorVersion: "0.0.0",
    verticals: ["LAB"],
    extractionMethod: "FILE",
    status: "UNTESTED",
    capabilities: [],
    limitations: ["Not tested; assessment required; no support claim"],
    market: "EG",
    notesEn: "Backlog placeholder. Status UNTESTED — never advertise as supported.",
  },
  {
    id: "mh-eg-radiology-pacs-a",
    vendor: "EG-market-backlog",
    productName: "Common Egyptian radiology PACS (generic)",
    productVersion: "unknown",
    connectorVersion: "0.0.0",
    verticals: ["RADIOLOGY"],
    extractionMethod: "DICOM",
    status: "UNTESTED",
    capabilities: [],
    limitations: ["Not tested; assessment required; no support claim"],
    market: "EG",
    notesEn: "Backlog placeholder. Status UNTESTED — never advertise as supported.",
  },
  {
    id: "mh-report-tabular",
    vendor: "Kiorly",
    productName: "Vendor tabular report export",
    productVersion: "*",
    connectorVersion: "0.5.0",
    verticals: ["CLINIC", "PHARMACY", "LAB", "DENTAL"],
    extractionMethod: "REPORT",
    status: "ASSESSMENT_REQUIRED",
    capabilities: ["READ_ONLY_EXTRACT", "MAPPING_TEMPLATE"],
    limitations: ["Layout variance high"],
    market: "GLOBAL",
    notesEn: "Customer-exported reports only.",
  },
] as const;

export function listMhConnectors(filter?: {
  vertical?: string;
  extractionMethod?: ExtractionMethod;
  status?: CatalogStatus;
  market?: "EG" | "GLOBAL";
}): MhConnectorCatalogEntry[] {
  return MH_CONNECTOR_CATALOG.filter((c) => {
    if (filter?.vertical && !c.verticals.includes(filter.vertical)) return false;
    if (filter?.extractionMethod && c.extractionMethod !== filter.extractionMethod) return false;
    if (filter?.status && c.status !== filter.status) return false;
    if (filter?.market && c.market !== filter.market) return false;
    return true;
  });
}

export function getMhConnector(id: string): MhConnectorCatalogEntry | undefined {
  return MH_CONNECTOR_CATALOG.find((c) => c.id === id);
}

export function isFalselyClaimedSupported(entry: MhConnectorCatalogEntry): boolean {
  if (entry.status === "UNTESTED" || entry.status === "UNSUPPORTED") return false;
  if (entry.market === "EG" && entry.vendor === "EG-market-backlog") return true;
  return false;
}

export function assertNoFalseSupportClaims(catalog: readonly MhConnectorCatalogEntry[] = MH_CONNECTOR_CATALOG): void {
  for (const e of catalog) {
    const notes = e.notesEn.toLowerCase();
    const claimsSupported =
      /\b(is|fully|officially)\s+supported\b/.test(notes) ||
      (notes.includes("supported") && !notes.includes("never") && !notes.includes("not ") && !notes.includes("no support"));
    if (e.status === "UNTESTED" && (e.capabilities.length > 0 || claimsSupported)) {
      throw new Error(`false_support_claim:${e.id}`);
    }
    if (isFalselyClaimedSupported(e)) {
      throw new Error(`false_support_claim:${e.id}`);
    }
  }
}
