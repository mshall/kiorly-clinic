import { canonicalJson, sha256Hex, snapshotIntegrityOk } from "@kiorly/erx-core";
import type { Prisma } from "@prisma/client";

/**
 * CM05 (founder-approved Clinic modification; record integrity, ADR-025, no flag): the signed visit note is frozen at every sign and re-sign as canonical
 * JSON with a SHA-256 digest, chained to the previous version's digest. Same canonical form as the prescription snapshot (@kiorly/erx-core).
 * Rows are immutable (database trigger). Existing signed notes receive a v1 labelled CAPTURED_AT_MIGRATION by the one-off backfill.
 */
export const NOTE_SNAPSHOT_SCHEMA = "kiorly.note.snapshot/1";
export const NOTE_PROVENANCE = { SIGNED: "SIGNED", RESIGNED: "RESIGNED", CAPTURED_AT_MIGRATION: "CAPTURED_AT_MIGRATION" } as const;
export type NoteProvenance = (typeof NOTE_PROVENANCE)[keyof typeof NOTE_PROVENANCE];

export type NoteSnapshotContent = {
  schema: typeof NOTE_SNAPSHOT_SCHEMA;
  encounterId: string;
  version: number;
  previousDigest: string | null;
  provenance: NoteProvenance;
  signedAt: string;
  signedBy: { userId: string | null; displayName: string | null };
  visitType: string;
  note: { chiefComplaint: string | null; subjective: string | null; objective: string | null; assessment: string | null; plan: string | null };
  vitals: {
    heartRate: number | null; spo2: number | null; bpSystolic: number | null; bpDiastolic: number | null;
    temperature: string | null; weightKg: string | null; heightCm: string | null; extra: unknown;
  };
  diagnoses: { icd10Code: string; descriptionEn: string; descriptionAr: string | null; isPrimary: boolean }[];
  template: { clinicalTemplateId: string | null; answers: unknown };
  followUp: { weeks: number | null; note: string | null };
  noMedications: boolean;
};

/** What the snapshot is built from (the encounter row and its diagnoses as stored at sign time). */
export type NoteSource = {
  id: string; visitType: string; chiefComplaint: string | null; subjective: string | null; objective: string | null; assessment: string | null; plan: string | null;
  vitalsJson: unknown; heartRate: number | null; spo2: number | null; bpSystolic: number | null; bpDiastolic: number | null;
  temperature: { toString(): string } | null; weightKg: { toString(): string } | null; heightCm: { toString(): string } | null;
  clinicalTemplateId: string | null; specialtyFormResponses: unknown; followUpWeeks: number | null; followUpNote: string | null; noMedications: boolean;
  diagnoses: { icd10Code: string; descriptionEn: string; descriptionAr: string | null; isPrimary: boolean; createdAt: Date }[];
};

const dec = (v: { toString(): string } | null) => (v == null ? null : v.toString());

export function buildNoteContent(
  src: NoteSource,
  meta: { version: number; previousDigest: string | null; provenance: NoteProvenance; signedAt: Date; signedBy: { userId: string | null; displayName: string | null } },
): NoteSnapshotContent {
  return {
    schema: NOTE_SNAPSHOT_SCHEMA,
    encounterId: src.id,
    version: meta.version,
    previousDigest: meta.previousDigest,
    provenance: meta.provenance,
    signedAt: meta.signedAt.toISOString(),
    signedBy: meta.signedBy,
    visitType: src.visitType,
    note: { chiefComplaint: src.chiefComplaint, subjective: src.subjective, objective: src.objective, assessment: src.assessment, plan: src.plan },
    vitals: {
      heartRate: src.heartRate, spo2: src.spo2, bpSystolic: src.bpSystolic, bpDiastolic: src.bpDiastolic,
      temperature: dec(src.temperature), weightKg: dec(src.weightKg), heightCm: dec(src.heightCm), extra: src.vitalsJson ?? null,
    },
    diagnoses: [...src.diagnoses]
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.icd10Code.localeCompare(b.icd10Code))
      .map((d) => ({ icd10Code: d.icd10Code, descriptionEn: d.descriptionEn, descriptionAr: d.descriptionAr, isPrimary: d.isPrimary })),
    template: { clinicalTemplateId: src.clinicalTemplateId, answers: src.specialtyFormResponses ?? null },
    followUp: { weeks: src.followUpWeeks, note: src.followUpNote },
    noMedications: src.noMedications,
  };
}

export function digestNote(content: NoteSnapshotContent): { canonical: string; digest: string } {
  const canonical = canonicalJson(content);
  return { canonical, digest: sha256Hex(canonical) };
}

export const noteIntegrityOk = (row: { canonicalJson: string; digestSha256: string }) => snapshotIntegrityOk(row);

/** Fields compared between versions; the meta fields (version, digest, signer, time) are shown separately and never diffed. */
const DIFF_SKIP = new Set(["schema", "encounterId", "version", "previousDigest", "provenance", "signedAt", "signedBy"]);

function flatten(value: unknown, prefix: string, out: Map<string, string | null>) {
  if (value === null || value === undefined) { out.set(prefix, null); return; }
  if (Array.isArray(value)) {
    if (prefix === "diagnoses") {
      out.set(prefix, (value as NoteSnapshotContent["diagnoses"]).map((d) => `${d.icd10Code} ${d.descriptionEn}${d.isPrimary ? " (primary)" : ""}`).join("\n") || null);
      return;
    }
    out.set(prefix, value.length ? canonicalJson(value) : null);
    return;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (!entries.length && prefix) { out.set(prefix, null); return; }
    for (const [k, v] of entries) if (!(prefix === "" && DIFF_SKIP.has(k))) flatten(v, prefix ? `${prefix}.${k}` : k, out);
    return;
  }
  out.set(prefix, String(value));
}

export type NoteFieldChange = { field: string; before: string | null; after: string | null };

/** Field-level changes from `before` to `after` (a field missing on one side reads as empty), in a stable order. */
export function diffNotes(before: NoteSnapshotContent | null, after: NoteSnapshotContent): NoteFieldChange[] {
  const a = new Map<string, string | null>(), b = new Map<string, string | null>();
  if (before) flatten(before, "", a);
  flatten(after, "", b);
  const keys = [...new Set([...a.keys(), ...b.keys()])].sort();
  return keys.flatMap((field) => {
    const x = a.get(field) ?? null, y = b.get(field) ?? null;
    return x === y ? [] : [{ field, before: x, after: y }];
  });
}

export const NOTE_SOURCE_SELECT = {
  id: true, visitType: true, chiefComplaint: true, subjective: true, objective: true, assessment: true, plan: true, vitalsJson: true,
  heartRate: true, spo2: true, bpSystolic: true, bpDiastolic: true, temperature: true, weightKg: true, heightCm: true,
  clinicalTemplateId: true, specialtyFormResponses: true, followUpWeeks: true, followUpNote: true, noMedications: true,
  diagnoses: { select: { icd10Code: true, descriptionEn: true, descriptionAr: true, isPrimary: true, createdAt: true } },
} satisfies Prisma.EncounterSelect;

type Tx = Prisma.TransactionClient;

/**
 * Writes the next version for an encounter inside the caller's transaction (sign, re-sign, or the backfill). The version number and previous digest come
 * from the latest row, read FOR UPDATE on the encounter so two concurrent signs cannot write the same version (the unique key also refuses it).
 */
export async function writeNoteSnapshot(
  tx: Tx,
  args: { tenantId: string; encounterId: string; provenance: NoteProvenance; signedAt: Date; signedByUserId: string | null },
): Promise<{ id: string; version: number; digest: string }> {
  await tx.$queryRaw`SELECT id FROM "Encounter" WHERE id = ${args.encounterId} AND "tenantId" = ${args.tenantId} FOR UPDATE`;
  const src = await tx.encounter.findFirstOrThrow({ where: { id: args.encounterId, tenantId: args.tenantId }, select: NOTE_SOURCE_SELECT });
  const prev = await tx.encounterNoteSnapshot.findFirst({ where: { tenantId: args.tenantId, encounterId: args.encounterId }, orderBy: { version: "desc" }, select: { id: true, version: true, digestSha256: true } });
  const signer = args.signedByUserId ? await tx.user.findFirst({ where: { id: args.signedByUserId }, select: { displayName: true } }) : null;
  const version = (prev?.version ?? 0) + 1;
  const content = buildNoteContent(src as NoteSource, { version, previousDigest: prev?.digestSha256 ?? null, provenance: args.provenance, signedAt: args.signedAt, signedBy: { userId: args.signedByUserId, displayName: signer?.displayName ?? null } });
  const { canonical, digest } = digestNote(content);
  const row = await tx.encounterNoteSnapshot.create({
    data: { tenantId: args.tenantId, encounterId: args.encounterId, version, previousSnapshotId: prev?.id ?? null, provenance: args.provenance, canonicalJson: canonical, digestSha256: digest, signedAt: args.signedAt, signedByUserId: args.signedByUserId },
    select: { id: true },
  });
  return { id: row.id, version, digest };
}
