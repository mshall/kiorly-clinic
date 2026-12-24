import { HttpException, Injectable } from "@nestjs/common";
import { PatientsService } from "../patients/patients.service";
import { PatientCreateIdempotencyService } from "../patients/patient-create-idempotency.service";
import type { JwtUser } from "../auth/jwt-user";
import { AuditService } from "../audit/audit.service";
import { IdentityMatchService } from "../patient-identity/identity-match.service";
import { PATIENT_IDENTITY_CONFLICT } from "../patient-identity/identity-core.contract";
import type { OfflineDraftSyncDto } from "./offline-drafts.dto";

export type DraftSyncResult =
  | { status: "CREATED" | "REPLAYED"; patientId: string; mrn: string; clientDraftId: string }
  | { status: "NEEDS_REVIEW"; clientDraftId: string; reason: "POSSIBLE_MATCH" | "PHONE_IN_USE" | "NATIONAL_ID_IN_USE" | typeof PATIENT_IDENTITY_CONFLICT | "REJECTED_BY_CHECKS"; code?: string; candidates: Array<{ patientId: string; mrn: string; fullNameEn: string; fullNameAr: string | null; birthYear: number | null; outcome: string; score: number; nationalIdMasked: string | null; phoneMasked: string | null }> };

/** Codes of the normal create path that mean "a human must look": never retried automatically, never merged. */
export function reviewReasonOf(e: unknown): { reason: Extract<DraftSyncResult, { status: "NEEDS_REVIEW" }>["reason"]; code?: string } | null {
  if (!(e instanceof HttpException)) return null;
  const status = e.getStatus();
  const body = e.getResponse() as { code?: string; message?: string } | string;
  const code = typeof body === "string" ? undefined : body.code;
  const msg = typeof body === "string" ? body : (body.message ?? "");
  if (code === "PHONE_IN_USE") return { reason: "PHONE_IN_USE", code };
  if (code === PATIENT_IDENTITY_CONFLICT) return { reason: PATIENT_IDENTITY_CONFLICT, code };
  if (/nationalId already in use/i.test(msg)) return { reason: "NATIONAL_ID_IN_USE", code: "NATIONAL_ID_IN_USE" };
  if (status === 409) return { reason: PATIENT_IDENTITY_CONFLICT, code };
  if (status === 400 && code && /^NATIONAL_ID_/.test(code)) return { reason: "REJECTED_BY_CHECKS", code };
  return null; // anything else (validation of the form, 5xx) is a plain error: the draft stays as it is and the user fixes or retries it
}

@Injectable()
export class OfflineDraftsService {
  constructor(
    private readonly patients: PatientsService,
    private readonly idem: PatientCreateIdempotencyService,
    private readonly match: IdentityMatchService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Sync of ONE provisional registration made offline. Idempotent on the key. Order: replay, possible-match check (stops, never merges), then the NORMAL create path
   * (MRN generated, phone / national id / identity guards). Any case a human must judge answers 200 NEEDS_REVIEW and writes nothing.
   */
  async sync(tenantId: string, user: JwtUser, key: string, body: OfflineDraftSyncDto): Promise<DraftSyncResult> {
    // one in-flight sync per key (all instances): a parallel duplicate waits and then replays the first request's patient, never a false NEEDS_REVIEW
    return this.idem.withKeyLock(tenantId, user, key, () => this.syncLocked(tenantId, user, key, body));
  }

  private async syncLocked(tenantId: string, user: JwtUser, key: string, body: OfflineDraftSyncDto): Promise<DraftSyncResult> {
    const load = (id: string) => this.patients.getById(tenantId, id, user);
    const prior = await this.idem.find(tenantId, user, key);
    if (prior) {
      const p = await load(prior);
      return { status: "REPLAYED", patientId: p.id, mrn: p.mrn, clientDraftId: body.clientDraftId };
    }
    const d = body.patient;
    if (!body.registerAsNew) {
      const found = await this.match.search(tenantId, user, {
        nationalId: d.nationalId, phone: d.phone, nameAr: `${d.firstNameAr} ${d.lastNameAr}`.trim(), nameEn: `${d.firstNameEn} ${d.lastNameEn}`.trim(),
        dob: d.dob?.slice(0, 10), sex: d.gender === "M" ? "male" : d.gender === "F" ? "female" : undefined,
      });
      const hits = found.candidates.filter((c) => c.outcome !== "NO_MATCH");
      if (hits.length) {
        // a parallel request with the SAME key may have just created this very patient: that is a replay, not a match to review
        const raced = await this.idem.find(tenantId, user, key);
        if (raced) { const p = await load(raced); return { status: "REPLAYED", patientId: p.id, mrn: p.mrn, clientDraftId: body.clientDraftId }; }
        return this.review(tenantId, user, body, "POSSIBLE_MATCH", undefined, hits);
      }
    }
    try {
      const r = await this.idem.run(tenantId, user, key, () => this.patients.create(tenantId, d, user), load);
      await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: d.homeBranchId ?? null, action: "OFFLINE_DRAFT_SYNCED", resource: "Patient", resourceId: r.patient.id, metadata: { replayed: r.replayed, registerAsNew: !!body.registerAsNew } });
      return { status: r.replayed ? "REPLAYED" : "CREATED", patientId: r.patient.id, mrn: r.patient.mrn, clientDraftId: body.clientDraftId };
    } catch (e) {
      const why = reviewReasonOf(e);
      if (!why) throw e;
      return this.review(tenantId, user, body, why.reason, why.code, []);
    }
  }

  private async review(tenantId: string, user: JwtUser, body: OfflineDraftSyncDto, reason: Extract<DraftSyncResult, { status: "NEEDS_REVIEW" }>["reason"], code: string | undefined, hits: Array<Awaited<ReturnType<IdentityMatchService["search"]>>["candidates"][number]>): Promise<DraftSyncResult> {
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: body.patient.homeBranchId ?? null, action: "OFFLINE_DRAFT_NEEDS_REVIEW", resource: "Patient", resourceId: null, metadata: { reason, code: code ?? null, candidateIds: hits.map((h) => h.patientId) } });
    return {
      status: "NEEDS_REVIEW", clientDraftId: body.clientDraftId, reason, ...(code ? { code } : {}),
      candidates: hits.map((h) => ({ patientId: h.patientId, mrn: h.mrn, fullNameEn: h.fullNameEn, fullNameAr: h.fullNameAr, birthYear: h.birthYear, outcome: h.outcome, score: h.score, nationalIdMasked: h.nationalIdMasked, phoneMasked: h.phoneMasked })),
    };
  }
}
