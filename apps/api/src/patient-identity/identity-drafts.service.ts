import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import {
  extractFromEgyptianIdOcr,
  extractFromInsuranceCardOcr,
  extractFromSpeechTranscript,
  type IdOcrExtraction,
  type InsuranceExtraction,
  type SpeechExtraction,
} from "@kiorly/patient-identity";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { DOCUMENT_TEXT_PROVIDER, type DocumentTextProvider } from "./document-text.provider";
import type { IdOcrDraftBodyDto, InsuranceOcrDraftBodyDto, VoiceDraftBodyDto } from "./dto/identity.dto";
import { IdentityMatchService, type IdentityMatchResponse, type IdentityQuery } from "./identity-match.service";

/**
 * Onboarding drafts: text in, a DRAFT out. Nothing here writes a patient, a document or an identifier; every response says the values are unconfirmed
 * and a human must review them. Extraction is deterministic pattern matching (no model), values the text does not contain stay empty, and approximate
 * ages stay ages (never a date of birth).
 */
export type DraftSource = "VOICE_TRANSCRIPT_UNCONFIRMED" | "OCR_UNCONFIRMED" | "SCANNED_NOT_VERIFIED";

const OCR_MAX_LINES = 60;
const TRANSCRIPT_MAX = 4000;

@Injectable()
export class IdentityDraftsService {
  constructor(
    private readonly match: IdentityMatchService,
    private readonly audit: AuditService,
    @Inject(DOCUMENT_TEXT_PROVIDER) private readonly provider: DocumentTextProvider,
  ) {}

  private async note(user: JwtUser, kind: string, found: string[]): Promise<void> {
    // Field NAMES and counts only: never a value, never the text.
    await this.audit.recordEvent({
      tenantId: user.tenantId!,
      actorId: user.userId,
      clinicId: null,
      action: "PATIENT_DRAFT_EXTRACTED",
      resource: "PatientIdentity",
      resourceId: null,
      metadata: { kind, fieldsFound: found, providerMode: this.provider.mode },
    });
  }

  async fromVoice(tenantId: string, user: JwtUser, body: VoiceDraftBodyDto): Promise<{
    source: "VOICE_TRANSCRIPT_UNCONFIRMED";
    reviewRequired: true;
    draft: SpeechExtraction;
    match: IdentityMatchResponse | null;
  }> {
    let text = body.transcript ?? "";
    if (body.mockSample && this.provider.mode === "mock") text = (await this.provider.transcribeAudio({ bytes: 0, seconds: 0, locale: body.locale })).transcript;
    if (text.length > TRANSCRIPT_MAX) throw new BadRequestException({ code: "TRANSCRIPT_TOO_LONG", message: `Transcript is limited to ${TRANSCRIPT_MAX} characters` });
    const draft = extractFromSpeechTranscript(text, { now: new Date() });
    const query: IdentityQuery = {
      nationalId: draft.nationalId?.value,
      phone: draft.mobile?.value,
      ...(draft.nameAr ? { nameAr: draft.nameAr.value } : {}),
      ...(draft.nameEn ? { nameEn: draft.nameEn.value } : {}),
      approxAgeYears: draft.approxAgeYears?.value,
      sex: draft.sex?.value,
    };
    const match = await this.match.search(tenantId, user, query);
    await this.note(user, "voice", Object.entries(draft).filter(([k, v]) => v && !["missing", "uncertain", "flags", "dob"].includes(k)).map(([k]) => k));
    return { source: "VOICE_TRANSCRIPT_UNCONFIRMED", reviewRequired: true, draft, match };
  }

  async fromIdOcr(tenantId: string, user: JwtUser, body: IdOcrDraftBodyDto): Promise<{
    source: "OCR_UNCONFIRMED";
    reviewRequired: true;
    draft: IdOcrExtraction;
    match: IdentityMatchResponse | null;
  }> {
    let lines = body.lines ?? [];
    if (body.mockSample && this.provider.mode === "mock") lines = (await this.provider.recognizeIdCard({ side: body.side })).lines;
    if (lines.length > OCR_MAX_LINES) throw new BadRequestException({ code: "TOO_MANY_LINES", message: `At most ${OCR_MAX_LINES} lines` });
    const draft = extractFromEgyptianIdOcr(lines, body.side, { now: new Date() });
    const match = body.side === "front" && (draft.nationalId || draft.nameAr)
      ? await this.match.search(tenantId, user, {
          nationalId: draft.nationalId?.value,
          nameAr: draft.nameAr?.value,
          dob: draft.dob?.value,
          sex: draft.sex?.value,
        })
      : null;
    await this.note(user, `id_ocr_${body.side}`, Object.entries(draft).filter(([k, v]) => v && !["side", "flags", "source"].includes(k)).map(([k]) => k));
    return { source: "OCR_UNCONFIRMED", reviewRequired: true, draft, match };
  }

  async fromInsuranceOcr(user: JwtUser, body: InsuranceOcrDraftBodyDto): Promise<{
    source: "SCANNED_NOT_VERIFIED";
    reviewRequired: true;
    draft: InsuranceExtraction;
    eligibilityChecked: false;
  }> {
    let lines = body.lines ?? [];
    if (body.mockSample && this.provider.mode === "mock") lines = (await this.provider.recognizeInsuranceCard()).lines;
    if (lines.length > OCR_MAX_LINES) throw new BadRequestException({ code: "TOO_MANY_LINES", message: `At most ${OCR_MAX_LINES} lines` });
    const draft = extractFromInsuranceCardOcr(lines);
    await this.note(user, "insurance_ocr", Object.entries(draft).filter(([k, v]) => v && !["source", "flags"].includes(k)).map(([k]) => k));
    // No insurer has an agreement: nothing here checks eligibility, coverage or the member id with an insurer.
    return { source: "SCANNED_NOT_VERIFIED", reviewRequired: true, draft, eligibilityChecked: false };
  }
}
