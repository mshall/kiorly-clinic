import { canonicalJson, digestOfContent as coreDigestOfContent, sha256Hex, snapshotIntegrityOk } from "@kiorly/erx-core";
import { Prisma, RxSnapshotProvenance, RxSnapshotStatus, type PrismaClient } from "@prisma/client";
import { assessPrescriber } from "./erx-prescriber-gate";
import { resolveRxValidity } from "./erx-policy";
import { printedRxItem, type PrintedRx, type PrintedRxItem } from "./rx-print";
import { parseDurationDays } from "./rx-duration";

/** ERX P0-5 — immutable prescription snapshot written at sign time (canonical JSON + SHA-256). Digest only: there is NO cryptographic signature yet (P1-5 adds the signer). */

export const RX_SNAPSHOT_SCHEMA = "kiorly.rx.snapshot/2"; // /1 snapshots (before 29 Nov 2026 evening) lack prescriber identity, validity and quantities; readers accept both

/** Canonical JSON, SHA-256 and the integrity check live in `@kiorly/erx-core` (shared with Pharmacy and Kiorly); re-exported here so callers and stored digests are unchanged. */
export { canonicalJson, sha256Hex, snapshotIntegrityOk };

export type RxSnapshotContent = {
  schema: typeof RX_SNAPSHOT_SCHEMA;
  encounterId: string;
  version: number;
  previousDigest: string | null;
  issuedAt: string;
  clinic: { id?: string; nameEn: string; nameAr: string | null };
  prescriber: RxPrescriberIdentity;
  patient: { name: string };
  /** Always present on new snapshots: org setting, then market `clinicalConfig.rxValidityDays`, then the 14 day product default (founder 30 Nov 2026). */
  validity?: { days: number; validUntil: string };
  items: PrintedRxItem[];
};

/** Prescriber identity as the Clinic holds it at sign time (ERX P0-5; fields beyond displayName absent in /1 snapshots). */
export type RxPrescriberIdentity = {
  displayName: string;
  userId?: string;
  licenceNo?: string | null;
  licenceVerified?: boolean;
  profession?: string | null;
  specialty?: string | null;
};

export type SnapshotSource = {
  encounterId: string;
  clinicNameEn: string;
  clinicNameAr: string | null;
  doctorName: string;
  patientName: string;
  issuedAt: Date;
  items: PrintedRxItem[];
  clinicId?: string;
  prescriber?: Omit<RxPrescriberIdentity, "displayName">;
  validityDays?: number | null;
};

export function buildSnapshotContent(src: SnapshotSource, version: number, previousDigest: string | null): RxSnapshotContent {
  return {
    schema: RX_SNAPSHOT_SCHEMA,
    encounterId: src.encounterId,
    version,
    previousDigest,
    issuedAt: src.issuedAt.toISOString(),
    clinic: { ...(src.clinicId ? { id: src.clinicId } : {}), nameEn: src.clinicNameEn, nameAr: src.clinicNameAr },
    prescriber: { displayName: src.doctorName, ...(src.prescriber ?? {}) },
    patient: { name: src.patientName },
    ...(src.validityDays ? { validity: { days: src.validityDays, validUntil: new Date(src.issuedAt.getTime() + src.validityDays * 86_400_000).toISOString() } } : {}),
    items: src.items,
  };
}

export function digestOfContent(content: RxSnapshotContent): { canonical: string; digest: string } {
  return coreDigestOfContent(content);
}

export function printedFromSnapshot(
  row: { canonicalJson: string; version: number; digestSha256: string; provenance: RxSnapshotProvenance },
  verifyUrl: string | null,
): PrintedRx {
  const c = JSON.parse(row.canonicalJson) as RxSnapshotContent;
  return {
    encounterId: c.encounterId,
    clinicNameEn: c.clinic.nameEn,
    clinicNameAr: c.clinic.nameAr,
    doctorName: c.prescriber.displayName,
    patientName: c.patient.name,
    signedAt: c.issuedAt,
    items: c.items,
    verifyUrl,
    version: row.version,
    digestShort: row.digestSha256.slice(0, 12),
    legacy: row.provenance === RxSnapshotProvenance.UNSIGNED_LEGACY,
  };
}

type Db = PrismaClient | Prisma.TransactionClient;

/** Same id the hand-off event uses: the encounter id for version 1, `<encounterId>:v<N>` later (kept local to avoid an import cycle with rx-signing). */
const rxIdOf = (encounterId: string, version: number): string => (version === 1 ? encounterId : `${encounterId}:v${version}`);

const medicationInclude = {
  drugProduct: {
    select: {
      brandNameEn: true,
      strength: true,
      defaultSigAr: true,
      form: true,
      ingredients: { select: { ingredient: { select: { nameEn: true } } } },
    },
  },
} as const;

/** Loads the live visit content that a snapshot is taken from. Returns null when there is nothing to prescribe. */
export async function loadSnapshotSource(db: Db, tenantId: string, encounterId: string): Promise<SnapshotSource | null> {
  const enc = await db.encounter.findFirst({
    where: { id: encounterId, tenantId },
    include: {
      clinic: { select: { nameEn: true, nameAr: true } },
      clinician: { select: { id: true, displayName: true, profession: true } },
      tenant: { select: { erxValidityDays: true, market: { select: { clinicalConfig: true } } } },
      patient: { select: { firstNameEn: true, lastNameEn: true } },
      medications: { include: medicationInclude, orderBy: { createdAt: "asc" } },
    },
  });
  if (!enc || !enc.signedAt || !enc.medications.length) return null;
  const verification = await db.clinicianVerification.findFirst({
    where: { userId: enc.clinician.id, tenantId },
    select: { status: true, verifiedProfession: true, nextReverifyAt: true, syndicateNumber: true, verifiedSpecialty: true, specialty: true },
  });
  const licence =
    verification?.syndicateNumber?.trim() ||
    (await db.professionalRegistration.findFirst({ where: { userId: enc.clinician.id, tenantId }, orderBy: { createdAt: "asc" }, select: { registrationNumber: true } }))?.registrationNumber?.trim() ||
    null;
  const elig = assessPrescriber(verification, enc.clinician.profession ?? null);
  return {
    encounterId: enc.id,
    clinicNameEn: enc.clinic.nameEn,
    clinicNameAr: enc.clinic.nameAr?.trim() || null,
    doctorName: enc.clinician.displayName,
    patientName: `${enc.patient.firstNameEn} ${enc.patient.lastNameEn}`.trim(),
    issuedAt: enc.signedAt,
    items: enc.medications.map(printedRxItem),
    clinicId: enc.clinicId,
    prescriber: {
      userId: enc.clinician.id,
      licenceNo: licence,
      licenceVerified: elig.eligible,
      profession: enc.clinician.profession ?? null,
      specialty: verification?.verifiedSpecialty ?? verification?.specialty ?? null,
    },
    validityDays: resolveRxValidity({ orgDays: enc.tenant?.erxValidityDays, clinicalConfig: enc.tenant?.market?.clinicalConfig }).days,
  };
}

/**
 * Write the next snapshot version for an encounter (sign time, or the lazy legacy backfill). The previous version, if any, is
 * linked and marked SUPERSEDED. Retries once on the (encounterId, version) unique race.
 */
export async function writeSnapshot(
  db: Db,
  args: {
    tenantId: string;
    encounterId: string;
    source: SnapshotSource;
    issuedByUserId: string | null;
    prescriberVerification: string | null;
    provenance: RxSnapshotProvenance;
  },
) {
  const latest = await db.prescriptionSnapshot.findFirst({
    where: { encounterId: args.encounterId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const content = buildSnapshotContent(args.source, version, latest?.digestSha256 ?? null);
  const { canonical, digest } = digestOfContent(content);
  const row = await db.prescriptionSnapshot.create({
    data: {
      tenantId: args.tenantId,
      encounterId: args.encounterId,
      version,
      previousSnapshotId: latest?.id ?? null,
      // WP2: explicit replacement link (not part of the signed content, so v1 and v2 digests are unchanged). A revoked or cancelled predecessor is not "replaced".
      replacesRxId: latest && (latest.status === RxSnapshotStatus.ISSUED || latest.status === RxSnapshotStatus.SUPERSEDED) ? rxIdOf(args.encounterId, latest.version) : null,
      provenance: args.provenance,
      canonicalJson: canonical,
      digestSha256: digest,
      issuedAt: args.source.issuedAt,
      issuedByUserId: args.issuedByUserId,
      prescriberVerification: args.prescriberVerification,
    },
  });
  if (latest && latest.status === RxSnapshotStatus.ISSUED) {
    await db.prescriptionSnapshot.update({
      where: { id: latest.id },
      data: { status: RxSnapshotStatus.SUPERSEDED, supersededAt: new Date(), replacedByRxId: rxIdOf(args.encounterId, version) },
    });
  } else if (latest && latest.status === RxSnapshotStatus.SUPERSEDED && !latest.replacedByRxId) {
    await db.prescriptionSnapshot.update({ where: { id: latest.id }, data: { replacedByRxId: rxIdOf(args.encounterId, version) } });
  }
  return row;
}

/**
 * Amend: the issued content is being replaced. Mark ISSUED snapshots SUPERSEDED and revoke every live QR/PDF token.
 * Returns the number of revoked tokens and the snapshots THIS call moved (id, version, digest): each snapshot is moved by a conditional update
 * (status still ISSUED), so under two concurrent amends only one caller sees it and only that caller announces it (ERX P2-6).
 */
export async function supersedeOnAmend(
  db: Db,
  tenantId: string,
  encounterId: string,
  reason: "AMENDED" | "SUPERSEDED" = "AMENDED",
): Promise<{ revokedTokens: number; superseded: { id: string; version: number; digestSha256: string }[] }> {
  const now = new Date();
  const issued = await db.prescriptionSnapshot.findMany({ where: { tenantId, encounterId, status: RxSnapshotStatus.ISSUED }, select: { id: true, version: true, digestSha256: true }, orderBy: { version: "asc" } });
  const superseded: { id: string; version: number; digestSha256: string }[] = [];
  for (const s of issued) {
    const moved = await db.prescriptionSnapshot.updateMany({ where: { id: s.id, status: RxSnapshotStatus.ISSUED }, data: { status: RxSnapshotStatus.SUPERSEDED, supersededAt: now } });
    if (moved.count === 1) superseded.push(s);
  }
  const res = await db.prescriptionVerificationToken.updateMany({
    where: { tenantId, encounterId, revokedAt: null },
    data: { revokedAt: now, revokeReason: reason },
  });
  return { revokedTokens: res.count, superseded };
}

/** WP2: has the prescription's own validity window (not the QR token's) run out? Legacy snapshots with no validity are never "expired" here. */
export function snapshotValidityExpired(row: { canonicalJson: string }, now: Date): boolean {
  try {
    const c = JSON.parse(row.canonicalJson) as RxSnapshotContent;
    if (!c.validity?.validUntil) return false;
    const t = new Date(c.validity.validUntil).getTime();
    return Number.isNaN(t) || now.getTime() >= t;
  } catch {
    return true; // unreadable: fail closed
  }
}

/** Pack `clinicalConfig.rxValidityDays` (1 to 3650). Null when the market states none; `resolveRxValidity` then applies the product default. */
export function rxValidityDays(clinicalConfig: unknown): number | null {
  const cfg = clinicalConfig && typeof clinicalConfig === "object" ? (clinicalConfig as Record<string, unknown>) : {};
  const n = Number(cfg.rxValidityDays);
  return Number.isInteger(n) && n >= 1 && n <= 3650 ? n : null;
}

/** Quantity only when the doctor entered one; contract 1.15.0 still requires a number on PrescriptionIssued items, so the legacy placeholder 1 travels labelled UNSPECIFIED. */
export function prescriptionIssuedData(
  snap: { canonicalJson: string; version: number; issuedAt: Date },
  extra: { prescriptionId: string; encounterId: string; clinicId: string; patientRef: string; prescriberId: string; consentToken: string },
): Record<string, unknown> {
  const c = JSON.parse(snap.canonicalJson) as RxSnapshotContent;
  const p = c.prescriber;
  return {
    ...extra,
    issuedAt: snap.issuedAt.toISOString(),
    ...(c.validity ? { validUntil: c.validity.validUntil, validityDays: c.validity.days } : {}),
    prescriber: {
      id: p.userId ?? extra.prescriberId,
      name: p.displayName,
      ...(p.licenceNo ? { licenceNo: p.licenceNo } : {}),
      licenceVerified: Boolean(p.licenceVerified),
      ...(p.profession ? { profession: p.profession } : {}),
      ...(p.specialty ? { specialty: String(p.specialty) } : {}),
      facility: { id: c.clinic.id ?? extra.clinicId, name: c.clinic.nameEn, ...(c.clinic.nameAr ? { nameAr: c.clinic.nameAr } : {}) },
    },
    items: c.items.map((m) => ({
      // Fail-safe (30 Nov 2026): never guess an ingredient. A line with no catalogue ingredient (free-text drug) is sent with an EMPTY
      // activeIngredient and the free text only under drugName, so the Pharmacy cannot match it by ingredient and a pharmacist must identify it.
      // The contract requires the key; an empty string is valid and means "not identified" (no contracts bump needed).
      activeIngredient: m.ingredients[0]?.trim() ? m.ingredients[0].trim() : "",
      drugName: m.brand,
      ...(m.strength ? { strength: m.strength } : {}),
      ...(m.dosage ? { dose: m.dosage } : {}),
      ...(m.form ? { form: m.form } : {}),
      ...(m.route ? { route: m.route } : {}),
      ...(m.frequency ? { frequency: m.frequency } : {}),
      ...(m.duration && parseDurationDays(m.duration) ? { durationDays: parseDurationDays(m.duration) } : {}),
      quantity: m.quantity && m.quantity > 0 ? m.quantity : 1,
      quantitySource: m.quantity && m.quantity > 0 ? "PRESCRIBER" : "UNSPECIFIED",
      ...(m.refills != null ? { refills: m.refills } : {}),
    })),
  };
}

/** PRESCRIPTION_SHARED items (optional structured lines): quantity is omitted entirely when the doctor gave none. */
export function sharedRxItems(canonical: string): Record<string, unknown>[] {
  const c = JSON.parse(canonical) as RxSnapshotContent;
  return c.items.slice(0, 50).map((m) => ({
    name: m.brand.slice(0, 200),
    ...(m.dosage ? { dose: m.dosage.slice(0, 100) } : {}),
    ...(m.frequency ? { frequency: m.frequency.slice(0, 100) } : {}),
    ...(m.duration && parseDurationDays(m.duration) ? { durationDays: parseDurationDays(m.duration) } : {}),
    ...(m.ingredients[0] ? { activeIngredient: m.ingredients[0].slice(0, 200) } : {}),
    ...(m.strength ? { strength: m.strength.slice(0, 100) } : {}),
    ...(m.form ? { form: m.form.slice(0, 100) } : {}),
    ...(m.route ? { route: m.route.slice(0, 100) } : {}),
    ...(m.quantity && m.quantity > 0 ? { quantity: m.quantity, quantitySource: "PRESCRIBER" } : { quantitySource: "UNSPECIFIED" }),
    ...(m.quantity && m.quantityUnit ? { quantityUnit: m.quantityUnit.slice(0, 40) } : {}),
    ...(m.refills != null ? { refills: m.refills } : {}),
  }));
}

export function sharedPrescriberAndValidity(canonical: string, clinicId: string): Record<string, unknown> {
  const c = JSON.parse(canonical) as RxSnapshotContent;
  const p = c.prescriber;
  return {
    ...(c.validity ? { validUntil: c.validity.validUntil, validityDays: c.validity.days } : {}),
    prescriber: {
      id: p.userId ?? "",
      name: p.displayName,
      ...(p.licenceNo ? { licenceNo: p.licenceNo } : {}),
      licenceVerified: Boolean(p.licenceVerified),
      ...(p.profession ? { profession: p.profession } : {}),
      ...(p.specialty ? { specialty: String(p.specialty) } : {}),
      facility: { id: c.clinic.id ?? clinicId, name: c.clinic.nameEn, ...(c.clinic.nameAr ? { nameAr: c.clinic.nameAr } : {}) },
    },
  };
}
