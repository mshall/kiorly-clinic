import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  evaluateLinkingAuthorization,
  hasArabicLetters,
  hasSufficientInfo,
  normalizeArabicName,
  rankCandidates,
  resolutionStateFromMatch,
  stripNonDigits,
  toAsciiDigits,
  type IdentityResolutionState,
  type MatchOutcome,
  type MatchReason,
  type PatientRecord,
  type SexValue,
} from "@kiorly/patient-identity";
import type { JwtUser } from "../auth/jwt-user";
import { fetchPatientListClinicScopeIds } from "../common/clinic-scope";
import { PrismaService } from "../prisma/prisma.service";
import { canonicalPhone, maskedIdentifiers, toIdentityRecord } from "./identity-core";

/** The query fields of one identity search. Every field is optional; the engine decides whether the query is informative enough. */
export interface IdentityQuery {
  nationalId?: string;
  passportNo?: string;
  phone?: string;
  nameAr?: string;
  nameEn?: string;
  dob?: string;
  approxAgeYears?: number;
  sex?: SexValue;
  mrn?: string;
}

export interface IdentityMatchCandidate {
  patientId: string;
  mrn: string;
  fullNameEn: string;
  fullNameAr: string | null;
  birthYear: number | null;
  sex: string;
  nationalIdMasked: string | null;
  phoneMasked: string | null;
  outcome: MatchOutcome;
  score: number;
  /** Attribute names and results only (never the compared values). */
  reasons: Array<Pick<MatchReason, "attribute" | "result" | "similarity">>;
  /** EMPI resolution state derived from match outcome (before staff authorization). */
  resolutionState: IdentityResolutionState;
  /** Always false from match alone — staff must explicitly link; clinical access is separate. */
  mayAutoLink: false;
  /** Blockers explaining why match alone never creates a cross-record link. */
  linkBlockers: string[];
}

export interface IdentityMatchResponse {
  outcome: MatchOutcome;
  sufficient: boolean;
  candidates: IdentityMatchCandidate[];
  /** Query fields the Clinic cannot compare (Clinic patients have no passport column). */
  ignoredFields: string[];
  /** Always true: no government check exists behind any identifier here. */
  formatCheckOnly: true;
  /** EMPI: probabilistic / verified match never grants clinical access from this API. */
  clinicalAccessGranted: false;
}

const CANDIDATE_CAP = 50;
const TOP_N = 5;

/** Attach EMPI resolution / no-auto-link fields to a ranked match (shared by desk match and passport scan). */
export function withLinkingGateFields(
  base: Omit<IdentityMatchCandidate, "resolutionState" | "mayAutoLink" | "linkBlockers">,
): IdentityMatchCandidate {
  const resolutionState = resolutionStateFromMatch(base.outcome);
  const linkGate = evaluateLinkingAuthorization({
    matchOutcome: base.outcome,
    resolutionState,
    assurance: base.outcome === "VERIFIED_EXISTING" ? "IA3" : "IA1",
    linkingAuthorized: false,
    centralMatchingPermitted: false,
  });
  return { ...base, resolutionState, mayAutoLink: false, linkBlockers: linkGate.blockers };
}
const SELECT = {
  id: true, mrn: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true,
  dob: true, gender: true, phone: true, nationalId: true,
} satisfies Prisma.PatientSelect;
type Row = Prisma.PatientGetPayload<{ select: typeof SELECT }>;

const isoDob = (s?: string): string | undefined => (s && /^\d{4}-\d{2}-\d{2}$/.test(s.trim()) ? s.trim() : undefined);

/** Phone spellings a stored value can have, so the (tenantId, phone) index can be used for equality; a tail match covers the rest. */
export function phoneVariants(raw: string): { variants: string[]; tail: string | null } {
  const digits = stripNonDigits(toAsciiDigits(raw));
  const canon = canonicalPhone(raw);
  const set = new Set<string>();
  if (raw.trim()) set.add(raw.trim());
  if (canon) {
    set.add(canon);
    set.add(canon.slice(1)); // 201xxxxxxxxx
    if (canon.startsWith("+20")) set.add(`0${canon.slice(3)}`); // 01xxxxxxxxx
  }
  if (digits) set.add(digits);
  const tail = digits.length >= 9 ? digits.slice(-9) : null;
  return { variants: [...set].slice(0, 8), tail };
}

@Injectable()
export class IdentityMatchService {
  constructor(private readonly prisma: PrismaService) {}

  async marketCountry(tenantId: string): Promise<string> {
    const t = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { market: { select: { code: true } } } });
    return (t?.market?.code ?? "EG").toUpperCase();
  }

  /** Query to engine record. A free-text nationality is never guessed: the national id is compared in the organisation's market country. */
  toQueryRecord(q: IdentityQuery, country: string): PatientRecord {
    const rec: PatientRecord = {};
    const nid = q.nationalId?.trim();
    if (nid) { rec.nationalId = stripNonDigits(toAsciiDigits(nid)) || nid; rec.nationalIdCountry = country; }
    const phone = canonicalPhone(q.phone);
    if (phone) rec.mobileE164 = phone;
    if (q.nameAr?.trim()) rec.nameAr = q.nameAr.trim();
    if (q.nameEn?.trim()) rec.nameEn = q.nameEn.trim();
    const dob = isoDob(q.dob);
    if (dob) rec.dob = dob;
    if (typeof q.approxAgeYears === "number" && !dob) rec.approxAgeYears = q.approxAgeYears;
    if (q.sex) rec.sex = q.sex;
    if (q.mrn?.trim()) rec.mrn = q.mrn.trim();
    return rec;
  }

  /** Indexed, tenant scoped, bounded candidate retrieval. Never an unbounded scan. */
  async retrieve(tenantId: string, q: IdentityQuery, scopeIds: string[] | null): Promise<Row[]> {
    if (scopeIds !== null && scopeIds.length === 0) return [];
    const scope: Prisma.PatientWhereInput[] = scopeIds
      ? [{ OR: [{ homeBranchId: { in: scopeIds } }, { encounters: { some: { clinicId: { in: scopeIds } } } }] }]
      : [];
    const base = (extra: Prisma.PatientWhereInput): Prisma.PatientWhereInput => ({ tenantId, deletedAt: null, AND: [extra, ...scope] });
    const find = (where: Prisma.PatientWhereInput) => this.prisma.patient.findMany({ where: base(where), select: SELECT, take: CANDIDATE_CAP });
    const jobs: Array<Promise<Row[]>> = [];

    const nid = q.nationalId?.trim();
    if (nid) {
      const digits = stripNonDigits(toAsciiDigits(nid));
      jobs.push(find({ nationalId: { in: [...new Set([nid, digits].filter(Boolean))] } }));
    }
    if (q.mrn?.trim()) jobs.push(find({ mrn: q.mrn.trim() }));
    if (q.phone?.trim()) {
      const { variants, tail } = phoneVariants(q.phone);
      jobs.push(find({ phone: { in: variants } }));
      if (tail) jobs.push(find({ phone: { endsWith: tail } }));
    }
    const prefixes = this.namePrefixes(q);
    if (prefixes.en.length) jobs.push(find({ OR: prefixes.en.map((p) => ({ firstNameEn: { startsWith: p } })) }));
    if (prefixes.ar.length) jobs.push(find({ OR: prefixes.ar.map((p) => ({ firstNameAr: { startsWith: p } })) }));

    const seen = new Map<string, Row>();
    for (const rows of await Promise.all(jobs)) for (const r of rows) if (seen.size < CANDIDATE_CAP && !seen.has(r.id)) seen.set(r.id, r);
    return [...seen.values()];
  }

  private namePrefixes(q: IdentityQuery): { en: string[]; ar: string[] } {
    const en = new Set<string>(), ar = new Set<string>();
    const add = (full?: string) => {
      const first = full?.trim().split(/\s+/)[0];
      if (!first || first.length < 2) return;
      if (hasArabicLetters(first)) {
        ar.add(first);
        const norm = normalizeArabicName(first);
        if (norm && norm !== first) ar.add(norm);
      } else {
        en.add(first);
        en.add(first.charAt(0).toUpperCase() + first.slice(1).toLowerCase());
      }
    };
    add(q.nameAr); add(q.nameEn);
    return { en: [...en], ar: [...ar] };
  }

  async search(tenantId: string, user: JwtUser, q: IdentityQuery, opts: { excludePatientIds?: string[] } = {}): Promise<IdentityMatchResponse> {
    const country = await this.marketCountry(tenantId);
    const query = this.toQueryRecord(q, country);
    const ignoredFields = q.passportNo?.trim() ? ["passportNo"] : [];
    if (!hasSufficientInfo(query)) {
      return {
        outcome: "INSUFFICIENT_INFO",
        sufficient: false,
        candidates: [],
        ignoredFields,
        formatCheckOnly: true,
        clinicalAccessGranted: false,
      };
    }
    const scopeIds = await fetchPatientListClinicScopeIds(this.prisma, tenantId, user);
    const rows = (await this.retrieve(tenantId, q, scopeIds)).filter((r) => !opts.excludePatientIds?.includes(r.id));
    const byId = new Map(rows.map((r) => [r.id, r]));
    const ranked = rankCandidates(query, rows.map((r) => toIdentityRecord(r, country)), undefined, { now: new Date() })
      .filter((m) => m.outcome !== "NO_MATCH" && m.outcome !== "INSUFFICIENT_INFO")
      .slice(0, TOP_N);
    const candidates: IdentityMatchCandidate[] = ranked.map((m) => {
      const r = byId.get(m.candidateId)!;
      return withLinkingGateFields({
        patientId: r.id,
        mrn: r.mrn,
        fullNameEn: `${r.firstNameEn} ${r.lastNameEn}`.trim(),
        fullNameAr: r.firstNameAr || r.lastNameAr ? `${r.firstNameAr ?? ""} ${r.lastNameAr ?? ""}`.trim() : null,
        birthYear: r.dob ? r.dob.getUTCFullYear() : null,
        sex: r.gender,
        nationalIdMasked: maskedIdentifiers(r).nationalIdMasked,
        phoneMasked: maskedIdentifiers(r).phoneMasked,
        outcome: m.outcome,
        score: m.score,
        reasons: m.reasons.filter((x) => x.result !== "missing").map((x) => ({ attribute: x.attribute, result: x.result, ...(x.similarity !== undefined ? { similarity: x.similarity } : {}) })),
      });
    });
    return {
      outcome: candidates[0]?.outcome ?? "NO_MATCH",
      sufficient: true,
      candidates,
      ignoredFields,
      formatCheckOnly: true,
      clinicalAccessGranted: false,
    };
  }
}
