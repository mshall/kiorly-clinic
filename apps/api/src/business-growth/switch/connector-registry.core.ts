/**
 * Adapter capability registry for Kiorly Switch.
 * Does not claim universal compatibility. Connectors require lawful customer-authorized access.
 */

export type ConnectorCapability =
  | "SCHEMA_DISCOVERY"
  | "READ_ONLY_EXTRACT"
  | "INCREMENTAL"
  | "ATTACHMENTS"
  | "FINANCIALS"
  | "INVENTORY"
  | "CLINICAL"
  | "MAPPING_TEMPLATE";

export type ConnectorDescriptor = {
  id: string;
  displayNameEn: string;
  displayNameAr: string;
  sourceKinds: string[];
  verticals: string[];
  capabilities: ConnectorCapability[];
  status: "AVAILABLE" | "ASSESSMENT_REQUIRED" | "IN_DEVELOPMENT" | "UNSUPPORTED";
  requiresOfficialExport: boolean;
  notesEn: string;
};

export const SWITCH_CONNECTOR_REGISTRY: readonly ConnectorDescriptor[] = [
  {
    id: "csv-utf8",
    displayNameEn: "CSV / Excel (UTF-8)",
    displayNameAr: "CSV / Excel (UTF-8)",
    sourceKinds: ["CSV", "XLSX", "XLS"],
    verticals: ["CLINIC", "PHARMACY", "DENTAL", "LAB", "RADIOLOGY", "NURSING", "MULTI_BRANCH"],
    capabilities: ["READ_ONLY_EXTRACT", "MAPPING_TEMPLATE", "FINANCIALS", "INVENTORY", "CLINICAL"],
    status: "AVAILABLE",
    requiresOfficialExport: true,
    notesEn: "Extends ON-05 ImportJob validation/commit. Critical clinical/financial mappings require specialist approval.",
  },
  {
    id: "json-export",
    displayNameEn: "JSON vendor export",
    displayNameAr: "تصدير JSON من المورّد",
    sourceKinds: ["JSON"],
    verticals: ["CLINIC", "PHARMACY", "DENTAL", "LAB", "RADIOLOGY", "NURSING"],
    capabilities: ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT", "MAPPING_TEMPLATE"],
    status: "AVAILABLE",
    requiresOfficialExport: true,
    notesEn: "Customer-provided JSON dumps only.",
  },
  {
    id: "xml-export",
    displayNameEn: "XML vendor export",
    displayNameAr: "تصدير XML من المورّد",
    sourceKinds: ["XML"],
    verticals: ["CLINIC", "LAB", "RADIOLOGY"],
    capabilities: ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT", "MAPPING_TEMPLATE"],
    status: "AVAILABLE",
    requiresOfficialExport: true,
    notesEn: "Customer-provided XML dumps only.",
  },
  {
    id: "postgres-readonly",
    displayNameEn: "PostgreSQL read-only extract",
    displayNameAr: "استخراج PostgreSQL للقراءة فقط",
    sourceKinds: ["POSTGRESQL"],
    verticals: ["CLINIC", "PHARMACY", "MULTI_BRANCH"],
    capabilities: ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT", "INCREMENTAL"],
    status: "ASSESSMENT_REQUIRED",
    requiresOfficialExport: false,
    notesEn: "Requires documented customer authorization, network allow-list, and read-only credentials. Never bypass competitor auth.",
  },
  {
    id: "mysql-readonly",
    displayNameEn: "MySQL read-only extract",
    displayNameAr: "استخراج MySQL للقراءة فقط",
    sourceKinds: ["MYSQL"],
    verticals: ["CLINIC", "PHARMACY", "DENTAL"],
    capabilities: ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT", "INCREMENTAL"],
    status: "ASSESSMENT_REQUIRED",
    requiresOfficialExport: false,
    notesEn: "Requires documented customer authorization and read-only credentials.",
  },
  {
    id: "mssql-readonly",
    displayNameEn: "Microsoft SQL Server read-only extract",
    displayNameAr: "استخراج SQL Server للقراءة فقط",
    sourceKinds: ["MSSQL"],
    verticals: ["CLINIC", "PHARMACY", "LAB", "RADIOLOGY"],
    capabilities: ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT"],
    status: "ASSESSMENT_REQUIRED",
    requiresOfficialExport: false,
    notesEn: "Common for legacy desktop HIS. Lawful access only.",
  },
  {
    id: "sqlite-file",
    displayNameEn: "SQLite backup file",
    displayNameAr: "ملف نسخ احتياطي SQLite",
    sourceKinds: ["SQLITE"],
    verticals: ["CLINIC", "DENTAL", "PHARMACY"],
    capabilities: ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT"],
    status: "ASSESSMENT_REQUIRED",
    requiresOfficialExport: true,
    notesEn: "Customer-provided backup files with malware scan and checksum verification.",
  },
  {
    id: "access-mdb",
    displayNameEn: "Microsoft Access export",
    displayNameAr: "تصدير Microsoft Access",
    sourceKinds: ["ACCESS", "MDB", "ACCDB"],
    verticals: ["CLINIC", "PHARMACY"],
    capabilities: ["READ_ONLY_EXTRACT", "MAPPING_TEMPLATE"],
    status: "IN_DEVELOPMENT",
    requiresOfficialExport: true,
    notesEn: "Prefer vendor CSV export when available.",
  },
  {
    id: "fhir-bundle",
    displayNameEn: "FHIR R4 bundle (where applicable)",
    displayNameAr: "حزمة FHIR R4 عند التوفر",
    sourceKinds: ["FHIR_JSON", "FHIR_XML"],
    verticals: ["CLINIC", "LAB", "RADIOLOGY"],
    capabilities: ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT", "CLINICAL", "ATTACHMENTS"],
    status: "ASSESSMENT_REQUIRED",
    requiresOfficialExport: true,
    notesEn: "Jurisdiction and partner certification may block production use.",
  },
  {
    id: "dicom-metadata",
    displayNameEn: "DICOM metadata (no image alteration)",
    displayNameAr: "بيانات DICOM الوصفية (دون تعديل الصور)",
    sourceKinds: ["DICOM"],
    verticals: ["RADIOLOGY"],
    capabilities: ["READ_ONLY_EXTRACT", "ATTACHMENTS"],
    status: "ASSESSMENT_REQUIRED",
    requiresOfficialExport: true,
    notesEn: "Does not alter diagnostic images or clinically meaningful metadata.",
  },
  {
    id: "proprietary-assess",
    displayNameEn: "Proprietary / unsupported system assessment",
    displayNameAr: "تقييم نظام خاص / غير مدعوم",
    sourceKinds: ["PROPRIETARY", "UNKNOWN"],
    verticals: ["CLINIC", "PHARMACY", "DENTAL", "LAB", "RADIOLOGY", "NURSING", "MULTI_BRANCH"],
    capabilities: ["MAPPING_TEMPLATE"],
    status: "UNSUPPORTED",
    requiresOfficialExport: true,
    notesEn: "Creates an assessment ticket for connector development. No reverse engineering.",
  },
] as const;

export function listConnectors(filter?: { vertical?: string; sourceKind?: string }): ConnectorDescriptor[] {
  return SWITCH_CONNECTOR_REGISTRY.filter((c) => {
    if (filter?.vertical && !c.verticals.includes(filter.vertical) && !c.verticals.includes("MULTI_BRANCH")) return false;
    if (filter?.sourceKind && !c.sourceKinds.map((s) => s.toUpperCase()).includes(filter.sourceKind.toUpperCase())) return false;
    return true;
  });
}

export function getConnector(id: string): ConnectorDescriptor | null {
  return SWITCH_CONNECTOR_REGISTRY.find((c) => c.id === id) ?? null;
}
