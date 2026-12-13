import { NotImplementedException } from "@nestjs/common";
import type { OcrLine } from "@kiorly/patient-identity";
import { httpDocumentTextProviderFromEnv } from "./http-document-text.provider";

/**
 * Adapter for the two recognisers behind the onboarding drafts: speech to text and OCR of an identity or insurance document.
 * The draft ENDPOINTS take text that a recogniser already produced (so the extraction, validation and "unconfirmed" labelling are real today);
 * this interface is where the recogniser itself plugs in. MODE follows the project rule (mock by default, real only by configuration):
 *   PATIENT_DOC_TEXT_MODE=mock|real   (mock is the default; "real" with PATIENT_DOC_TEXT_URL uses the sidecar, "real" without it answers 501 DOC_TEXT_PROVIDER_NOT_CONFIGURED).
 * The mock returns deterministic SYNTHETIC text (invented people, no real document, no real number).
 * Real OCR (self-hosted PaddleOCR or Tesseract) and an Egyptian-Arabic speech model are NEEDS_HUMAN: see Docs/KIORLY_NEEDS_HUMAN.md (Provider go-live).
 */
export type RecogniserStatus = "ok" | "retake" | "unavailable";
export interface RecogniserQuality { ok: boolean; retake: boolean; reasons: string[]; metrics?: Record<string, number> }
/** Optional extras a real recogniser adds (backwards compatible: the mock returns none of them). */
export interface RecogniserMeta { status?: RecogniserStatus; quality?: RecogniserQuality; reason?: string }

export interface DocumentTextProvider {
  readonly mode: "mock" | "real";
  /** `data` is the in-memory upload (never written anywhere by the caller). */
  transcribeAudio(input: { bytes: number; seconds: number; locale?: "ar" | "en"; data?: Uint8Array }): Promise<{ transcript: string; provider: string } & RecogniserMeta>;
  recognizeIdCard(input: { side: "front" | "back"; data?: Uint8Array }): Promise<{ lines: OcrLine[]; provider: string } & RecogniserMeta>;
  recognizeInsuranceCard(input?: { data?: Uint8Array }): Promise<{ lines: OcrLine[]; provider: string } & RecogniserMeta>;
}

export const DOCUMENT_TEXT_PROVIDER = Symbol("DOCUMENT_TEXT_PROVIDER");

/** SYNTHETIC only. The national id below is invented (valid shape, no real person). */
export class MockDocumentTextProvider implements DocumentTextProvider {
  readonly mode = "mock" as const;

  async transcribeAudio(input: { locale?: "ar" | "en" }) {
    const transcript = input.locale === "en"
      ? "patient name is Mona Adel Hassan, she is thirty five years old, female, phone zero one zero one two three four five six seven eight, lives in Nasr City"
      : "اسم المريضة منى عادل حسن عندها خمسة وتلاتين سنة ساكنة في مدينة نصر رقم تليفونها 01012345678";
    return { transcript, provider: "mock_doc_text" };
  }

  async recognizeIdCard(input: { side: "front" | "back" }) {
    const lines: OcrLine[] = input.side === "front"
      ? [
          { text: "جمهورية مصر العربية", confidence: 0.98 },
          { text: "بطاقة تحقيق الشخصية", confidence: 0.97 },
          { text: "منى عادل حسن", confidence: 0.93 },
          { text: "12 شارع النصر", confidence: 0.9 },
          { text: "مدينة نصر القاهرة", confidence: 0.9 },
          { text: "29001011234567", confidence: 0.95 },
        ]
      : [
          { text: "تاريخ انتهاء البطاقة 2031/05/20", confidence: 0.9 },
        ];
    return { lines, provider: "mock_doc_text" };
  }

  async recognizeInsuranceCard() {
    const lines: OcrLine[] = [
      { text: "Insurer: Example Health Insurance", confidence: 0.95 },
      { text: "Member ID: MEM1234567", confidence: 0.96 },
      { text: "Policy No: POL-778899", confidence: 0.94 },
      { text: "Expiry: 12/2027", confidence: 0.9 },
    ];
    return { lines, provider: "mock_doc_text" };
  }
}

/** The real recognisers are not wired. Fail closed and visibly, never fall back to guessing. */
export class UnconfiguredRealDocumentTextProvider implements DocumentTextProvider {
  readonly mode = "real" as const;
  private fail(): never {
    throw new NotImplementedException({ code: "DOC_TEXT_PROVIDER_NOT_CONFIGURED", message: "No OCR or speech provider is configured. Paste text or fill the form manually." });
  }
  async transcribeAudio(): Promise<never> { return this.fail(); }
  async recognizeIdCard(): Promise<never> { return this.fail(); }
  async recognizeInsuranceCard(): Promise<never> { return this.fail(); }
}

/**
 * mock (default) | real. real WITH PATIENT_DOC_TEXT_URL (+ optional PATIENT_DOC_TEXT_KEY) uses the self-hosted sidecar;
 * real WITHOUT a url stays unconfigured (501), never a silent mock.
 */
export function documentTextProviderFromEnv(env: NodeJS.ProcessEnv = process.env): DocumentTextProvider {
  if (env.PATIENT_DOC_TEXT_MODE?.trim().toLowerCase() !== "real") return new MockDocumentTextProvider();
  return httpDocumentTextProviderFromEnv(env) ?? new UnconfiguredRealDocumentTextProvider();
}
