/**
 * Depth Master 12.2 and T23 (slice L): migration center rules. Pure, integer minor units, no I/O, no AI.
 *
 * What the clinic can import today is exactly what the onboarding import supports (spreadsheet files for patients, appointments, price list and staff).
 * The center states that, shows mapping examples taken from the real templates, estimates effort from the ACTUAL size of the uploaded file and from the
 * rates measured in earlier rehearsals (an assumed rate is labelled as an assumption), and proves a rehearsal reversible: counts and financial totals are
 * taken before, after the trial import, and after the rollback, and the rollback must restore the starting snapshot exactly.
 */

export type MigrationEntity = "PATIENTS" | "APPOINTMENTS" | "PRICE_LIST" | "STAFF";

export interface SupportedSource {
  id: string;
  /** Plain description of the file the clinic provides. No third-party product is claimed as supported until a mapping for it has been built and tested. */
  fileKinds: readonly string[];
  entities: readonly MigrationEntity[];
  ownership: { dataOwner: "FACILITY"; importOperator: "FACILITY_ADMIN_OR_KIORLY_SUPPORT"; correctionOwner: "FACILITY_ADMIN" };
  exportBack: boolean;
  /** Where a lead looks for their current system's export: not supported yet means a person maps it by hand. */
  status: "SUPPORTED" | "MANUAL_MAPPING_BY_SUPPORT";
}

export const SUPPORTED_SOURCES: readonly SupportedSource[] = [
  { id: "spreadsheet-template", fileKinds: ["csv", "xlsx"], entities: ["PATIENTS", "APPOINTMENTS", "PRICE_LIST", "STAFF"], ownership: { dataOwner: "FACILITY", importOperator: "FACILITY_ADMIN_OR_KIORLY_SUPPORT", correctionOwner: "FACILITY_ADMIN" }, exportBack: true, status: "SUPPORTED" },
  { id: "other-system-export", fileKinds: ["csv", "xlsx"], entities: ["PATIENTS", "APPOINTMENTS", "PRICE_LIST", "STAFF"], ownership: { dataOwner: "FACILITY", importOperator: "FACILITY_ADMIN_OR_KIORLY_SUPPORT", correctionOwner: "FACILITY_ADMIN" }, exportBack: true, status: "MANUAL_MAPPING_BY_SUPPORT" },
];

export interface SupportOption { id: "SELF_SERVICE" | "ASSISTED_MAPPING" | "SUPPORT_RUN"; whenItFits: string; owner: string }
export const SUPPORT_OPTIONS: readonly SupportOption[] = [
  { id: "SELF_SERVICE", whenItFits: "Columns match the template or its Arabic or English headers; fewer than 5 percent of rows need review.", owner: "facility admin" },
  { id: "ASSISTED_MAPPING", whenItFits: "Columns differ from the template: support maps them once and the facility runs the import.", owner: "Kiorly support with the facility admin" },
  { id: "SUPPORT_RUN", whenItFits: "Appointments or balances are included: support runs the rehearsal with the facility finance owner present.", owner: "Kiorly support, facility finance owner signs off totals" },
];

/** Effort from actual size. Rates come from earlier measured rehearsals when given; otherwise the assumption is returned and flagged so nobody reads it as a measurement. */
export interface EffortInput { rows: number; rowsNeedingReview: number; rowsRejected: number; measuredRowsPerSecond?: number; measuredReviewSecondsPerRow?: number }
export interface EffortEstimate { importSeconds: number; reviewMinutes: number; basis: "MEASURED" | "ASSUMED"; assumptions: string[]; suggestedSupport: SupportOption["id"] }

export const ASSUMED_ROWS_PER_SECOND = 20;
export const ASSUMED_REVIEW_SECONDS_PER_ROW = 45;

export function estimateEffort(i: EffortInput): EffortEstimate {
  const rows = Math.max(0, Math.floor(i.rows));
  const rps = i.measuredRowsPerSecond && i.measuredRowsPerSecond > 0 ? i.measuredRowsPerSecond : ASSUMED_ROWS_PER_SECOND;
  const rev = i.measuredReviewSecondsPerRow && i.measuredReviewSecondsPerRow > 0 ? i.measuredReviewSecondsPerRow : ASSUMED_REVIEW_SECONDS_PER_ROW;
  const toReview = Math.max(0, i.rowsNeedingReview) + Math.max(0, i.rowsRejected);
  const share = rows === 0 ? 0 : toReview / rows;
  const assumptions: string[] = [];
  if (!(i.measuredRowsPerSecond && i.measuredRowsPerSecond > 0)) assumptions.push(`import speed assumed at ${ASSUMED_ROWS_PER_SECOND} rows per second until a rehearsal measures it`);
  if (!(i.measuredReviewSecondsPerRow && i.measuredReviewSecondsPerRow > 0)) assumptions.push(`review time assumed at ${ASSUMED_REVIEW_SECONDS_PER_ROW} seconds per flagged row until a rehearsal measures it`);
  return {
    importSeconds: Math.ceil(rows / rps),
    reviewMinutes: Math.ceil((toReview * rev) / 60),
    basis: assumptions.length === 0 ? "MEASURED" : "ASSUMED",
    assumptions,
    suggestedSupport: share > 0.05 || rows > 5000 ? "ASSISTED_MAPPING" : "SELF_SERVICE",
  };
}

export interface Snapshot { counts: Record<string, number>; /** money by currency in minor units: price list is not money held, appointments' fees and open balances are */ totalsMinor: Record<string, number>; checksum: string }

export function snapshot(counts: Record<string, number>, totalsMinor: Record<string, number>): Snapshot {
  const text = JSON.stringify([Object.entries(counts).sort(), Object.entries(totalsMinor).sort()]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return { counts: { ...counts }, totalsMinor: { ...totalsMinor }, checksum: h.toString(16).padStart(8, "0") };
}

export interface ImportReport { rowsRead: number; created: Record<string, number>; skippedDuplicates: number; rejected: number; reviewQueue: number; importedAmountMinor: Record<string, number> }

export interface Check { name: string; ok: boolean; expected: unknown; actual: unknown }
export interface RehearsalVerdict { ok: boolean; checks: Check[] }

const add = (a: Record<string, number>, b: Record<string, number>) => { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = (o[k] ?? 0) + v; return o; };
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const norm = (r: Record<string, number>) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== 0).sort());

/**
 * Verifies a rehearsal. Row accounting must close (read = created + skipped + rejected + review), the commit snapshot must equal before + what the report says
 * was created (counts and money), and the rollback snapshot must equal the starting snapshot including its checksum.
 */
export function verifyRehearsal(before: Snapshot, afterCommit: Snapshot, afterRollback: Snapshot, rep: ImportReport, entity: string): RehearsalVerdict {
  const createdTotal = Object.values(rep.created).reduce((s, n) => s + n, 0);
  const checks: Check[] = [
    { name: "row accounting closes", ok: rep.rowsRead === createdTotal + rep.skippedDuplicates + rep.rejected + rep.reviewQueue, expected: rep.rowsRead, actual: createdTotal + rep.skippedDuplicates + rep.rejected + rep.reviewQueue },
    { name: `${entity} count after = before + created`, ok: (afterCommit.counts[entity] ?? 0) === (before.counts[entity] ?? 0) + (rep.created[entity] ?? 0), expected: (before.counts[entity] ?? 0) + (rep.created[entity] ?? 0), actual: afterCommit.counts[entity] ?? 0 },
    { name: "all counts after = before + created", ok: eq(norm(afterCommit.counts), norm(add(before.counts, rep.created))), expected: norm(add(before.counts, rep.created)), actual: norm(afterCommit.counts) },
    { name: "financial totals after = before + imported amounts", ok: eq(norm(afterCommit.totalsMinor), norm(add(before.totalsMinor, rep.importedAmountMinor))), expected: norm(add(before.totalsMinor, rep.importedAmountMinor)), actual: norm(afterCommit.totalsMinor) },
    { name: "rollback restores counts", ok: eq(norm(afterRollback.counts), norm(before.counts)), expected: norm(before.counts), actual: norm(afterRollback.counts) },
    { name: "rollback restores financial totals", ok: eq(norm(afterRollback.totalsMinor), norm(before.totalsMinor)), expected: norm(before.totalsMinor), actual: norm(afterRollback.totalsMinor) },
    { name: "rollback checksum equals starting checksum", ok: afterRollback.checksum === before.checksum, expected: before.checksum, actual: afterRollback.checksum },
  ];
  return { ok: checks.every((c) => c.ok), checks };
}

/** A real (non-rehearsal) import may proceed only after the latest rehearsal of the same file hash passed, and not after the file changed. */
export function mayCommitForReal(rehearsal: { fileHash: string; verdict: RehearsalVerdict } | undefined, fileHash: string): { ok: boolean; reason?: "NO_REHEARSAL" | "FILE_CHANGED" | "REHEARSAL_FAILED" } {
  if (!rehearsal) return { ok: false, reason: "NO_REHEARSAL" };
  if (rehearsal.fileHash !== fileHash) return { ok: false, reason: "FILE_CHANGED" };
  if (!rehearsal.verdict.ok) return { ok: false, reason: "REHEARSAL_FAILED" };
  return { ok: true };
}
