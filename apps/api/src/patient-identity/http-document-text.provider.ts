/*
 * HttpDocumentTextProvider: talks to the self-hosted kiorly identity ML sidecar (POST /v1/ocr/id, /v1/ocr/insurance, /v1/stt).
 * Adapted from kiorly-identity-ml-eval/adapter. FAIL-SAFE: no method ever throws; timeout, network error, 4xx/5xx, bad JSON or an open
 * circuit breaker give status "unavailable" so manual registration is never blocked. The payload is sent from memory and never stored or logged.
 * The sidecar MUST be hosted in Egypt (patient data residency) and was evaluated on SYNTHETIC data only.
 */
import type { OcrLine } from "@kiorly/patient-identity";
import type { DocumentTextProvider, RecogniserQuality, RecogniserStatus } from "./document-text.provider";
export type { OcrLine };
export type QualityVerdict = RecogniserQuality;
export type ProviderStatus = RecogniserStatus;
export interface ModelInfo { name: string; version: string }
export interface ProviderMeta { provider: string; status: ProviderStatus; model?: ModelInfo; timingsMs?: Record<string, number>; reason?: string }

export interface OcrResult extends ProviderMeta { lines: OcrLine[]; quality?: QualityVerdict }
export interface SttResult extends ProviderMeta { transcript: string; language?: string; quality?: QualityVerdict }

export interface HttpProviderOptions {
  baseUrl: string;
  apiKey?: string;
  /** Per-call timeouts. OCR is seconds on CPU; STT scales with audio length. */
  ocrTimeoutMs?: number;
  sttTimeoutMs?: number;
  maxImageBytes?: number;
  maxAudioBytes?: number;
  /** Circuit breaker: after `failureThreshold` consecutive infrastructure failures, short-circuit to "unavailable" for `cooldownMs`. */
  failureThreshold?: number;
  cooldownMs?: number;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

const PROVIDER = "kiorly_identity_ml_sidecar";

export class HttpDocumentTextProvider implements DocumentTextProvider {
  readonly mode = "real" as const;
  readonly #o: Required<Omit<HttpProviderOptions, "apiKey">> & { apiKey?: string };
  #failures = 0;
  #openUntil = 0;

  constructor(opts: HttpProviderOptions) {
    this.#o = {
      baseUrl: opts.baseUrl.replace(/\/+$/, ""),
      apiKey: opts.apiKey,
      ocrTimeoutMs: opts.ocrTimeoutMs ?? 20_000,
      sttTimeoutMs: opts.sttTimeoutMs ?? 90_000,
      maxImageBytes: opts.maxImageBytes ?? 8 * 1024 * 1024,
      maxAudioBytes: opts.maxAudioBytes ?? 12 * 1024 * 1024,
      failureThreshold: opts.failureThreshold ?? 3,
      cooldownMs: opts.cooldownMs ?? 30_000,
      fetchImpl: opts.fetchImpl ?? fetch,
      now: opts.now ?? Date.now,
    };
  }

  get circuitOpen(): boolean { return this.#o.now() < this.#openUntil; }

  async recognizeIdCard(input: { side: "front" | "back"; data?: Uint8Array }): Promise<OcrResult> {
    return this.#ocr(`/v1/ocr/id?side=${input.side === "back" ? "back" : "front"}`, input.data);
  }

  async recognizeInsuranceCard(input: { data?: Uint8Array } = {}): Promise<OcrResult> {
    return this.#ocr("/v1/ocr/insurance", input.data);
  }

  async transcribeAudio(input: { bytes: number; seconds: number; locale?: "ar" | "en"; data?: Uint8Array }): Promise<SttResult> {
    const empty = (reason: string): SttResult => ({ transcript: "", provider: PROVIDER, status: "unavailable", reason });
    if (!input.data) return empty("NO_PAYLOAD");
    if (input.data.byteLength > this.#o.maxAudioBytes) return empty("PAYLOAD_TOO_LARGE");
    const q = input.locale ? `?locale=${input.locale}` : "";
    const r = await this.#post<{ transcript: string; language?: string; model?: ModelInfo; timingsMs?: Record<string, number>; quality?: QualityVerdict }>(`/v1/stt${q}`, input.data, "application/octet-stream", this.#o.sttTimeoutMs);
    if (!r.ok) return empty(r.reason);
    const b = r.body;
    if (typeof b?.transcript !== "string") return empty("BAD_RESPONSE");
    const retake = !!b.quality?.retake;
    return { transcript: b.transcript, provider: PROVIDER, status: retake ? "retake" : "ok", language: b.language, model: b.model, timingsMs: b.timingsMs, quality: b.quality };
  }

  async #ocr(path: string, data: Uint8Array | undefined): Promise<OcrResult> {
    const empty = (reason: string): OcrResult => ({ lines: [], provider: PROVIDER, status: "unavailable", reason });
    if (!data) return empty("NO_PAYLOAD");
    if (data.byteLength > this.#o.maxImageBytes) return empty("PAYLOAD_TOO_LARGE");
    const r = await this.#post<{ lines: OcrLine[]; model?: ModelInfo; timingsMs?: Record<string, number>; quality?: QualityVerdict }>(path, data, "application/octet-stream", this.#o.ocrTimeoutMs);
    if (!r.ok) return empty(r.reason);
    const b = r.body;
    if (!Array.isArray(b?.lines)) return empty("BAD_RESPONSE");
    const lines = b.lines.filter((l) => l && typeof l.text === "string" && Number.isFinite(l.confidence)).map((l) => ({ text: l.text, confidence: Math.max(0, Math.min(1, l.confidence)) }));
    return { lines, provider: PROVIDER, status: b.quality?.retake ? "retake" : "ok", quality: b.quality, model: b.model, timingsMs: b.timingsMs };
  }

  async #post<T>(path: string, body: Uint8Array, contentType: string, timeoutMs: number): Promise<{ ok: true; body: T } | { ok: false; reason: string }> {
    if (this.circuitOpen) return { ok: false, reason: "CIRCUIT_OPEN" };
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const headers: Record<string, string> = { "content-type": contentType, accept: "application/json" };
      if (this.#o.apiKey) headers["x-sidecar-key"] = this.#o.apiKey;
      const res = await this.#o.fetchImpl(this.#o.baseUrl + path, { method: "POST", body: body as unknown as BodyInit, headers, signal: ctl.signal });
      if (res.status >= 500 || res.status === 429) { this.#fail(); return { ok: false, reason: `HTTP_${res.status}` }; }
      if (!res.ok) { this.#failures = 0; return { ok: false, reason: `HTTP_${res.status}` }; } // client error (bad image): not an outage
      const json = (await res.json()) as T;
      this.#failures = 0;
      return { ok: true, body: json };
    } catch (e) {
      this.#fail();
      return { ok: false, reason: (e as { name?: string })?.name === "AbortError" ? "TIMEOUT" : "NETWORK_ERROR" };
    } finally {
      clearTimeout(timer);
    }
  }

  #fail(): void {
    this.#failures += 1;
    if (this.#failures >= this.#o.failureThreshold) { this.#openUntil = this.#o.now() + this.#o.cooldownMs; this.#failures = 0; }
  }
}

export function httpDocumentTextProviderFromEnv(env: NodeJS.ProcessEnv = process.env): HttpDocumentTextProvider | null {
  const url = env.PATIENT_DOC_TEXT_URL?.trim();
  if (!url) return null;
  return new HttpDocumentTextProvider({ baseUrl: url, apiKey: env.PATIENT_DOC_TEXT_KEY?.trim() || undefined });
}
