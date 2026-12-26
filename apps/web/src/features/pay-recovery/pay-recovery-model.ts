/** Pure, platform-free provider finance/recovery view model (RN-safe, no DOM or network import). */

export type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "product";

export const PROVIDER_VIEWS_FLAG_KEY = "pay.provider_balance_views_v1" as const;
export const NOT_INTEGRATED_CODE = "NOT_INTEGRATED" as const;

export type LegalGateState = "ACTIVE" | "INACTIVE_UNVALIDATED";
export interface LegalGate { readonly country: string; readonly state: LegalGateState; readonly missingKeys: readonly string[] }

export interface ProviderCurrencyBalance {
  readonly currency: string;
  readonly availableMinor: number;
  readonly pendingMinor: number;
  readonly reservedMinor: number;
  readonly heldMinor: number;
  readonly negativeMinor: number;
  readonly inTransitMinor: number;
}

export type BucketKey = "avail" | "pending" | "reserved" | "held" | "negative" | "inTransit";

export interface UpcomingPayoutRow { readonly id: string; readonly currency: string; readonly amountMinor: number; readonly deductionMinor: number; readonly netMinor: number; readonly scheduledForIso: string }
export interface RecoveryScheduleRow { readonly id: string; readonly currency: string; readonly remainingMinor: number; readonly installmentMinor: number; readonly nextDateIso: string; readonly state: "SCHEDULED" | "PAUSED" }
export interface ProviderHoldRow {
  readonly id: string;
  readonly currency: string;
  readonly amountMinor: number;
  readonly status: "HOLD_ACTIVE" | "HOLD_REVIEW";
  readonly templateValidated: boolean;
  readonly classKey: "hClassDispute" | "hClassRule" | "hClassTiming" | null;
  readonly reasonKey: "hReasonDocs" | "hReasonCheck" | "hReasonWindow" | null;
  readonly reviewDueIso: string;
}
export interface StatementRow { readonly id: string; readonly periodKey: string; readonly currency: string; readonly closingMinor: number }
export interface ThreadMessageRow { readonly id: string; readonly atIso: string; readonly author: "PROVIDER" | "FINANCE_OPS"; readonly bodyKey: "msgReviewUpdate" | "msgDocsRequested" | "msgCaseReceived" }

export interface ProviderFinanceSnapshot {
  readonly integration: "FIXTURE_PREVIEW" | "NOT_INTEGRATED";
  readonly providerRef: string;
  readonly country: string;
  readonly legalGate: LegalGate;
  readonly balances: readonly ProviderCurrencyBalance[];
  readonly upcomingPayouts: readonly UpcomingPayoutRow[];
  readonly recoveries: readonly RecoveryScheduleRow[];
  readonly holds: readonly ProviderHoldRow[];
  readonly statements: readonly StatementRow[];
  readonly messages: readonly ThreadMessageRow[];
}

export type PayActionResult<T = unknown> = { readonly ok: true; readonly code: string; readonly value?: T } | { readonly ok: false; readonly code: string };

export interface ReasonedDraftInput {
  readonly providerRef: string;
  readonly country: string;
  readonly subjectRef: string;
  readonly reasonCode: string;
}
export interface DisputeDraftInput extends ReasonedDraftInput { readonly idempotencyKey: string }
export interface AppealDraftInput extends ReasonedDraftInput { readonly idempotencyKey: string }

/** Typed port injected into the provider view. Real implementation is wired once U10 client methods exist. */
export interface PayRecoveryApi {
  getProviderSnapshot(providerRef: string): Promise<ProviderFinanceSnapshot>;
  downloadStatement(input: { readonly statementId: string; readonly idempotencyKey: string }): Promise<PayActionResult>;
  submitDispute(input: DisputeDraftInput): Promise<PayActionResult>;
  submitAppeal(input: AppealDraftInput): Promise<PayActionResult>;
}

export const DISPUTE_REASON_CODES = ["DUPLICATE_DEDUCTION", "AMOUNT_MISMATCH", "OTHER"] as const;
export const APPEAL_REASON_CODES = ["HOLD_REVIEW", "TIMING_REVIEW", "OTHER"] as const;

export function providerViewsFlagOn(value: boolean | null | undefined): boolean {
  return value !== false;
}

/** Legal overlay resolves ONLY the provider's own country; a gate from another country never counts as ACTIVE here. */
export function providerLegalGateForCountry(gate: LegalGate, providerCountry: string): LegalGate {
  if (gate.country !== providerCountry) return Object.freeze({ country: providerCountry, state: "INACTIVE_UNVALIDATED", missingKeys: Object.freeze([`${providerCountry}.countryOverlay`]) });
  return Object.freeze({ country: gate.country, state: gate.state === "ACTIVE" ? "ACTIVE" : "INACTIVE_UNVALIDATED", missingKeys: Object.freeze([...gate.missingKeys]) });
}

export function gateLabelKey(state: LegalGateState): string {
  return state === "ACTIVE" ? "gateActiveLabel" : "gateInactiveLabel";
}

function assertNonNegMinor(n: number): void {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error("INVALID_MINOR_AMOUNT");
}

export function bucketLabelKey(b: BucketKey): string {
  switch (b) {
    case "avail": return "bucketAvail";
    case "pending": return "bucketPending";
    case "reserved": return "bucketReserved";
    case "held": return "bucketHeld";
    case "negative": return "bucketNegative";
    case "inTransit": return "bucketInTransit";
  }
}

export function balanceCardsForCurrency(row: ProviderCurrencyBalance): readonly { readonly bucket: BucketKey; readonly labelKey: string; readonly amountMinor: number }[] {
  const pairs: readonly [BucketKey, number][] = [
    ["avail", row.availableMinor],
    ["pending", row.pendingMinor],
    ["reserved", row.reservedMinor],
    ["held", row.heldMinor],
    ["negative", row.negativeMinor],
    ["inTransit", row.inTransitMinor],
  ];
  for (const [, n] of pairs) assertNonNegMinor(n);
  return Object.freeze(pairs.map(([bucket, amountMinor]) => Object.freeze({ bucket, labelKey: bucketLabelKey(bucket), amountMinor })));
}

export function payoutNetConsistent(p: UpcomingPayoutRow): boolean {
  assertNonNegMinor(p.amountMinor);
  assertNonNegMinor(p.deductionMinor);
  assertNonNegMinor(p.netMinor);
  return p.amountMinor - p.deductionMinor === p.netMinor;
}

export interface ProviderHoldView {
  readonly statusLabelKey: string;
  readonly legalStateLabelKey: "noticeValidated" | "noticeUnvalidated";
  readonly showClassAndReason: boolean;
  readonly classLabelKey: ProviderHoldRow["classKey"];
  readonly reasonLabelKey: ProviderHoldRow["reasonKey"];
}

/** Provider sees neutral hold status and class/reason ONLY when validated template discloses them. */
export function providerHoldView(h: ProviderHoldRow): ProviderHoldView {
  const show = h.templateValidated === true && h.classKey !== null && h.reasonKey !== null;
  return Object.freeze({
    statusLabelKey: h.status === "HOLD_ACTIVE" ? "holdStActive" : "holdStReview",
    legalStateLabelKey: h.templateValidated === true ? "noticeValidated" : "noticeUnvalidated",
    showClassAndReason: show,
    classLabelKey: show ? h.classKey : null,
    reasonLabelKey: show ? h.reasonKey : null,
  });
}

export function recoveryStateLabelKey(s: RecoveryScheduleRow["state"]): string {
  return s === "SCHEDULED" ? "recScheduled" : "stPaused";
}

export type ValidateResult = { readonly ok: true } | { readonly ok: false; readonly fieldErrorKey: "errorSubjectRef" | "errorReasonCode" };

export function validateReasonedDraft(d: ReasonedDraftInput, allowedReasons: readonly string[]): ValidateResult {
  if (typeof d.subjectRef !== "string" || !/^[A-Za-z0-9_-]{3,80}$/.test(d.subjectRef) || /^\d+$/.test(d.subjectRef)) return { ok: false, fieldErrorKey: "errorSubjectRef" };
  if (!allowedReasons.includes(d.reasonCode)) return { ok: false, fieldErrorKey: "errorReasonCode" };
  return { ok: true };
}

export function buildProviderIdempotencyKey(parts: { readonly providerRef: string; readonly action: string; readonly subjectRef: string }): string {
  const enc = (s: string) => encodeURIComponent(s);
  if (!parts.providerRef || !parts.action || !parts.subjectRef) throw new Error("INVALID_IDEMPOTENCY_PARTS");
  return `pview|${enc(parts.providerRef)}|${enc(parts.action)}|${enc(parts.subjectRef)}`;
}

export type AttemptOutcome =
  | { readonly state: "validation"; readonly fieldErrorKey: string }
  | { readonly state: "done"; readonly ok: boolean; readonly code: string };

export async function runDisputeAttempt(api: PayRecoveryApi, draft: ReasonedDraftInput): Promise<AttemptOutcome> {
  const v = validateReasonedDraft(draft, DISPUTE_REASON_CODES);
  if (!v.ok) return Object.freeze({ state: "validation", fieldErrorKey: v.fieldErrorKey });
  const input: DisputeDraftInput = { ...draft, idempotencyKey: buildProviderIdempotencyKey({ providerRef: draft.providerRef, action: "dispute", subjectRef: draft.subjectRef }) };
  const r = await api.submitDispute(input);
  return Object.freeze({ state: "done", ok: r.ok === true, code: r.ok ? (r.code || "OK") : (r.code || NOT_INTEGRATED_CODE) });
}

export async function runAppealAttempt(api: PayRecoveryApi, draft: ReasonedDraftInput): Promise<AttemptOutcome> {
  const v = validateReasonedDraft(draft, APPEAL_REASON_CODES);
  if (!v.ok) return Object.freeze({ state: "validation", fieldErrorKey: v.fieldErrorKey });
  const input: AppealDraftInput = { ...draft, idempotencyKey: buildProviderIdempotencyKey({ providerRef: draft.providerRef, action: "appeal", subjectRef: draft.subjectRef }) };
  const r = await api.submitAppeal(input);
  return Object.freeze({ state: "done", ok: r.ok === true, code: r.ok ? (r.code || "OK") : (r.code || NOT_INTEGRATED_CODE) });
}

export async function runDownloadAttempt(api: PayRecoveryApi, input: { readonly statementId: string; readonly providerRef: string }): Promise<AttemptOutcome> {
  if (!input.statementId || !input.providerRef) throw new Error("INVALID_STATEMENT_INPUT");
  const idempotencyKey = buildProviderIdempotencyKey({ providerRef: input.providerRef, action: "statement", subjectRef: input.statementId });
  const r = await api.downloadStatement({ statementId: input.statementId, idempotencyKey });
  return Object.freeze({ state: "done", ok: r.ok === true, code: r.ok ? (r.code || "OK") : (r.code || NOT_INTEGRATED_CODE) });
}

export function disputeReasonLabelKey(code: string): string {
  return code === "DUPLICATE_DEDUCTION" ? "optDuplicate" : code === "AMOUNT_MISMATCH" ? "optAmountDiff" : "optOther";
}

export function appealReasonLabelKey(code: string): string {
  return code === "HOLD_REVIEW" ? "optHoldReview" : code === "TIMING_REVIEW" ? "optTimingReview" : "optOther";
}

/** Exact integer-minor formatting with Western digits and grouping; caller adds currency code inside dir=ltr. */
export function formatMinorDisplay(minor: number): string {
  assertNonNegMinor(minor);
  const major = Math.floor(minor / 100);
  const frac = String(minor % 100).padStart(2, "0");
  const grouped = new Intl.NumberFormat("en-US", { useGrouping: true, maximumFractionDigits: 0 }).format(major);
  return `${grouped}.${frac}`;
}
export function formSubmitAvailability(draft: ReasonedDraftInput, allowedReasons: readonly string[], busy: boolean): { readonly disabled: boolean; readonly reasonKey: "errorSubjectRef" | "errorReasonCode" | null } {
  if (busy) return Object.freeze({ disabled: true, reasonKey: null });
  const v = validateReasonedDraft(draft, allowedReasons);
  if (!v.ok) return Object.freeze({ disabled: true, reasonKey: v.fieldErrorKey });
  return Object.freeze({ disabled: false, reasonKey: null });
}

export function nextFocusIndex(currentIndex: number, delta: 1 | -1, count: number): number {
  if (count <= 0) return -1;
  if (currentIndex < 0 || currentIndex >= count) return delta === 1 ? 0 : count - 1;
  return (currentIndex + delta + count) % count;
}

export function dialogKeyAction(key: string, shiftKey: boolean, currentIndex: number, count: number, dismissible = true): { readonly preventDefault: boolean; readonly close: boolean; readonly focusIndex: number | null } {
  if (key === "Escape") return dismissible ? { preventDefault: true, close: true, focusIndex: null } : { preventDefault: true, close: false, focusIndex: null };
  if (key !== "Tab") return { preventDefault: false, close: false, focusIndex: null };
  const idx = nextFocusIndex(currentIndex, shiftKey ? -1 : 1, count);
  return { preventDefault: true, close: false, focusIndex: idx >= 0 ? idx : null };
}

export function pickFocusReturnCandidate(savedConnected: boolean, fallbackConnected: boolean): "saved" | "fallback" | "none" {
  if (savedConnected) return "saved";
  if (fallbackConnected) return "fallback";
  return "none";
}

export function providerPayEntryVisible(input: { readonly navAllowed: boolean; readonly flagValue?: boolean | null }): boolean {
  return input.navAllowed === true && providerViewsFlagOn(input.flagValue);
}
