/**
 * Depth Master 12.2 (slice L): daily exceptions inbox and handoff tracking. Pure, no I/O, no AI.
 *
 * The inbox is built from rows the clinic already holds (visits, reports, orders, refunds, reminders, balances) and from the marketplace
 * continuity exception queue (slice G, `ContinuityException`), which is read as a source and never copied or re-derived. Each exception has one
 * owner role, a due time, a priority and a stable dedupe key, so rebuilding the inbox twice gives the same rows and a resolved cause drops out.
 * Retries are idempotent (same client key returns the first outcome), capped, spaced, and need an explicit permission.
 */
import type { Priority, WorkItem } from "./worklist.core";

export type InboxKind =
  | "UNCONFIRMED_VISIT"
  | "OVERDUE_REPORT"
  | "UNFILLED_ORDER"
  | "PENDING_REFUND"
  | "FAILED_REMINDER"
  | "UNPAID_BALANCE"
  | "HANDOFF_EXCEPTION"
  | "HANDOFF_NOTIFICATION_FAILED";

export interface InboxSources {
  branchId: string;
  now: Date;
  /** Appointments tomorrow or today still not confirmed by the patient or the desk. */
  visits: Array<{ id: string; startsAt: Date; status: string; confirmedAt: Date | null; patientLabel: string; mrn?: string; phone?: string; version: number }>;
  /** Reports (lab, imaging, clinical) released or due, with the person who must review them. */
  reports: Array<{ id: string; dueAt: Date; reviewedAt: Date | null; reviewerId: string | null; amendedUnacknowledged?: boolean; patientLabel: string; mrn?: string; version: number }>;
  /** Orders (pharmacy, lab, supplies) placed but not fulfilled. */
  orders: Array<{ id: string; placedAt: Date; dueAt: Date; fulfilledQty: number; orderedQty: number; cancelled?: boolean; ownerId: string | null; label: string; version: number }>;
  refunds: Array<{ id: string; requestedAt: Date; status: "PENDING" | "APPROVED" | "COMPLETED" | "REJECTED"; amountMinor: number; patientLabel: string; version: number }>;
  reminders: Array<{ id: string; scheduledFor: Date; status: "SENT" | "FAILED" | "CANCELLED" | "PENDING"; attempts: number; lastAttemptAt: Date | null; failureCode?: string; patientLabel: string; version: number }>;
  balances: Array<{ id: string; openMinor: number; since: Date; patientLabel: string; mrn?: string; phone?: string; version: number }>;
  /** Rows of the marketplace continuity exception queue for this facility's handoffs. */
  handoffs: Array<{ key: string; ref: string; kind: string; ownerRole: string; severity: "MEDIUM" | "HIGH"; stage: string; dueAt: Date; status: "OPEN" | "CLAIMED" | "RESOLVED"; claimedBy: string | null; replays: number }>;
}

export interface InboxPolicy {
  /** A visit counts as unconfirmed this many hours before it starts. */
  confirmWithinHoursBefore: number;
  /** A balance must be at least this old before it is chased. */
  balanceGraceDays: number;
  /** A refund pending longer than this is high priority. */
  refundHighAfterHours: number;
  /** A reminder is retried at most this many times, spaced by this many minutes. */
  maxRetries: number;
  retrySpacingMinutes: number;
}

export const DEFAULT_INBOX_POLICY: InboxPolicy = {
  confirmWithinHoursBefore: 24,
  balanceGraceDays: 7,
  refundHighAfterHours: 48,
  maxRetries: 3,
  retrySpacingMinutes: 30,
};

const H = 3_600_000;

/** Which role owns a kind by default. A row with a named person keeps that person as owner. */
export const OWNER_ROLE: Record<InboxKind, string> = {
  UNCONFIRMED_VISIT: "receptionist",
  OVERDUE_REPORT: "clinician",
  UNFILLED_ORDER: "branch_manager",
  PENDING_REFUND: "finance",
  FAILED_REMINDER: "receptionist",
  UNPAID_BALANCE: "finance",
  HANDOFF_EXCEPTION: "branch_manager",
  HANDOFF_NOTIFICATION_FAILED: "receptionist",
};

export const KIND_PERMISSION: Record<InboxKind, string> = {
  UNCONFIRMED_VISIT: "inbox.visits",
  OVERDUE_REPORT: "inbox.reports",
  UNFILLED_ORDER: "inbox.orders",
  PENDING_REFUND: "inbox.refunds",
  FAILED_REMINDER: "inbox.reminders",
  UNPAID_BALANCE: "inbox.balances",
  HANDOFF_EXCEPTION: "inbox.handoffs",
  HANDOFF_NOTIFICATION_FAILED: "inbox.handoffs",
};

function item(kind: InboxKind, id: string, p: { branchId: string; priority: Priority; reason: string; ownerId?: string | null; dueAt: Date; searchable: string[]; route: string; version: number; stateTag: string }): WorkItem {
  return {
    id: `${kind}:${id}:${p.stateTag}`,
    kind,
    branchId: p.branchId,
    status: "OPEN",
    priority: p.priority,
    reason: p.reason,
    ownerId: p.ownerId ?? null,
    ownerRole: OWNER_ROLE[kind],
    dueAt: p.dueAt,
    searchable: p.searchable,
    drilldown: { route: p.route, params: { id } },
    version: p.version,
  };
}

/** Builds the day's inbox. Same input, same output; a cause that is fixed no longer appears; nothing is created for the future beyond the policy window. */
export function buildInbox(s: InboxSources, policy: InboxPolicy = DEFAULT_INBOX_POLICY): WorkItem[] {
  const out: WorkItem[] = [];
  const b = s.branchId;
  for (const v of s.visits) {
    if (v.confirmedAt || v.status === "CANCELLED" || v.status === "COMPLETED" || v.status === "NO_SHOW") continue;
    const hoursAhead = (v.startsAt.getTime() - s.now.getTime()) / H;
    if (hoursAhead > policy.confirmWithinHoursBefore || hoursAhead < -2) continue;
    out.push(item("UNCONFIRMED_VISIT", v.id, { branchId: b, priority: hoursAhead <= 4 ? "HIGH" : "NORMAL", reason: "VISIT_NOT_CONFIRMED", dueAt: new Date(v.startsAt.getTime() - 4 * H), searchable: [v.patientLabel, v.mrn ?? "", v.phone ?? ""], route: "/appointments/:id", version: v.version, stateTag: "v" }));
  }
  for (const r of s.reports) {
    if (r.reviewedAt && !r.amendedUnacknowledged) continue;
    if (r.dueAt.getTime() > s.now.getTime()) continue;
    out.push(item("OVERDUE_REPORT", r.id, { branchId: b, priority: r.amendedUnacknowledged ? "URGENT" : "HIGH", reason: r.amendedUnacknowledged ? "AMENDED_REPORT_NOT_ACKNOWLEDGED" : "REPORT_NOT_REVIEWED", ownerId: r.reviewerId, dueAt: r.dueAt, searchable: [r.patientLabel, r.mrn ?? ""], route: "/reports/:id", version: r.version, stateTag: r.amendedUnacknowledged ? "amended" : "unreviewed" }));
  }
  for (const o of s.orders) {
    if (o.cancelled || o.fulfilledQty >= o.orderedQty || o.dueAt.getTime() > s.now.getTime()) continue;
    out.push(item("UNFILLED_ORDER", o.id, { branchId: b, priority: o.fulfilledQty > 0 ? "NORMAL" : "HIGH", reason: o.fulfilledQty > 0 ? "ORDER_PARTLY_FILLED" : "ORDER_NOT_FILLED", ownerId: o.ownerId, dueAt: o.dueAt, searchable: [o.label], route: "/orders/:id", version: o.version, stateTag: `q${o.fulfilledQty}` }));
  }
  for (const r of s.refunds) {
    if (r.status !== "PENDING" && r.status !== "APPROVED") continue;
    const ageH = (s.now.getTime() - r.requestedAt.getTime()) / H;
    out.push(item("PENDING_REFUND", r.id, { branchId: b, priority: ageH >= policy.refundHighAfterHours ? "HIGH" : "NORMAL", reason: r.status === "APPROVED" ? "REFUND_APPROVED_NOT_PAID" : "REFUND_AWAITING_DECISION", dueAt: new Date(r.requestedAt.getTime() + policy.refundHighAfterHours * H), searchable: [r.patientLabel], route: "/billing/refunds/:id", version: r.version, stateTag: r.status }));
  }
  for (const r of s.reminders) {
    if (r.status !== "FAILED") continue;
    out.push(item("FAILED_REMINDER", r.id, { branchId: b, priority: "NORMAL", reason: r.failureCode ? `REMINDER_FAILED_${r.failureCode}` : "REMINDER_FAILED", dueAt: r.scheduledFor, searchable: [r.patientLabel], route: "/messaging/reminders/:id", version: r.version, stateTag: `a${r.attempts}` }));
  }
  for (const bal of s.balances) {
    if (bal.openMinor <= 0) continue;
    const ageDays = (s.now.getTime() - bal.since.getTime()) / (24 * H);
    if (ageDays < policy.balanceGraceDays) continue;
    out.push(item("UNPAID_BALANCE", bal.id, { branchId: b, priority: ageDays >= 60 ? "HIGH" : "NORMAL", reason: "BALANCE_OPEN", dueAt: new Date(bal.since.getTime() + policy.balanceGraceDays * 24 * H), searchable: [bal.patientLabel, bal.mrn ?? "", bal.phone ?? ""], route: "/billing/balances/:id", version: bal.version, stateTag: String(bal.openMinor) }));
  }
  for (const h of s.handoffs) {
    if (h.status === "RESOLVED") continue;
    const failedSend = h.kind === "NOTIFICATION_FAILED";
    const kind: InboxKind = failedSend ? "HANDOFF_NOTIFICATION_FAILED" : "HANDOFF_EXCEPTION";
    out.push({
      id: `${kind}:${h.key}`,
      kind,
      branchId: b,
      status: "OPEN",
      priority: h.severity === "HIGH" ? "URGENT" : "NORMAL",
      reason: h.kind,
      ownerId: h.claimedBy,
      ownerRole: h.ownerRole,
      dueAt: h.dueAt,
      searchable: [h.ref, h.key],
      drilldown: { route: "/continuity/exceptions/:key", params: { id: h.key } },
      version: h.replays,
    });
  }
  return out;
}

// ---------------------------------------------------------------- idempotent retries

export interface RetryRecord { attempts: number; lastAttemptAt: Date | null }
export interface RetryOutcome { status: "SENT_REQUEST" | "REFUSED"; reason?: "MISSING_PERMISSION" | "NOT_RETRYABLE" | "CAP_REACHED" | "TOO_SOON" | "KEY_REQUIRED" | "OUT_OF_SCOPE"; attempt: number; nextAllowedAt?: Date; replayed: boolean }
export type RetryLedger = Map<string, RetryOutcome>;

const RETRYABLE: readonly InboxKind[] = ["FAILED_REMINDER", "HANDOFF_NOTIFICATION_FAILED"];

/**
 * Requests one retry. The same clientKey always returns the first outcome (double click, network retry, two tabs): at most one send per attempt number.
 * Retry never changes what is sent; the caller re-sends the same stored message.
 */
export function requestRetry(
  kind: InboxKind,
  branchId: string,
  actor: { branchIds: readonly string[]; permissions: readonly string[] },
  record: RetryRecord,
  clientKey: string,
  ledger: RetryLedger,
  now: Date,
  policy: InboxPolicy = DEFAULT_INBOX_POLICY,
): RetryOutcome {
  if (!clientKey.trim()) return { status: "REFUSED", reason: "KEY_REQUIRED", attempt: record.attempts, replayed: false };
  const prior = ledger.get(clientKey);
  if (prior) return { ...prior, replayed: true };
  const refuse = (reason: NonNullable<RetryOutcome["reason"]>, extra: Partial<RetryOutcome> = {}): RetryOutcome => ({ status: "REFUSED", reason, attempt: record.attempts, replayed: false, ...extra });
  let out: RetryOutcome;
  if (!actor.branchIds.includes(branchId)) out = refuse("OUT_OF_SCOPE");
  else if (!RETRYABLE.includes(kind)) out = refuse("NOT_RETRYABLE");
  else if (!actor.permissions.includes("worklist.retry") || !actor.permissions.includes(KIND_PERMISSION[kind])) out = refuse("MISSING_PERMISSION");
  else if (record.attempts >= policy.maxRetries) out = refuse("CAP_REACHED");
  else if (record.lastAttemptAt && now.getTime() - record.lastAttemptAt.getTime() < policy.retrySpacingMinutes * 60_000) out = refuse("TOO_SOON", { nextAllowedAt: new Date(record.lastAttemptAt.getTime() + policy.retrySpacingMinutes * 60_000) });
  else out = { status: "SENT_REQUEST", attempt: record.attempts + 1, replayed: false };
  // a refusal for a missing key is not remembered; every other result is, so a repeat cannot turn a refusal into a send or the reverse
  ledger.set(clientKey, out);
  return out;
}

// ---------------------------------------------------------------- handoff tracking

export type HandoffState = "SENT" | "ACCEPTED" | "DECLINED" | "COMPLETED" | "EXPIRED";

export interface HandoffRecord {
  id: string;
  kind: string;
  sender: { type: "FACILITY" | "PERSON"; id: string };
  recipient: { type: "FACILITY" | "PERSON" | "PATIENT"; id: string };
  state: HandoffState;
  /** The person or role accountable right now. Never empty for an open handoff. */
  ownerId: string | null;
  ownerRole: string | null;
  sentAt: Date;
  /** Last time the recipient or an authorised person CONFIRMED something (accept, decline, progress), not the last time we sent a message. */
  lastConfirmedAt: Date | null;
  /** Hours the recipient may take to accept, and to show progress after accepting. */
  acceptWithinHours: number;
  progressWithinHours: number;
}

export type CorrectiveAction = "RESEND_SAME_MESSAGE" | "ASK_FOR_UPDATE" | "REASSIGN_OWNER" | "REROUTE_TO_ANOTHER_RECIPIENT" | "CONTACT_PATIENT" | "RECORD_PHONE_CONFIRMATION" | "CLOSE_AS_DONE_ELSEWHERE";

export interface HandoffTracking {
  elapsedMinutes: number;
  minutesSinceConfirmed: number | null;
  health: "ON_TRACK" | "AWAITING_ACCEPTANCE_OVERDUE" | "STALE_AFTER_ACCEPT" | "DECLINED_NEEDS_ACTION" | "EXPIRED_NEEDS_ACTION" | "NO_OWNER" | "DONE";
  responsible: { ownerId: string | null; ownerRole: string };
  /** Only safe actions: none changes clinical content, none deletes history, none closes a handoff the recipient has not confirmed. */
  safeActions: CorrectiveAction[];
}

export const ACTION_PERMISSION: Record<CorrectiveAction, string> = {
  RESEND_SAME_MESSAGE: "worklist.retry",
  ASK_FOR_UPDATE: "inbox.handoffs",
  REASSIGN_OWNER: "worklist.assign",
  REROUTE_TO_ANOTHER_RECIPIENT: "handoff.reroute",
  CONTACT_PATIENT: "inbox.handoffs",
  RECORD_PHONE_CONFIRMATION: "inbox.handoffs",
  CLOSE_AS_DONE_ELSEWHERE: "handoff.close",
};

export function trackHandoff(r: HandoffRecord, now: Date): HandoffTracking {
  const elapsedMinutes = Math.max(0, Math.floor((now.getTime() - r.sentAt.getTime()) / 60_000));
  const minutesSinceConfirmed = r.lastConfirmedAt ? Math.max(0, Math.floor((now.getTime() - r.lastConfirmedAt.getTime()) / 60_000)) : null;
  const ownerRole = r.ownerRole ?? "branch_manager";
  const responsible = { ownerId: r.ownerId, ownerRole };
  if (r.state === "COMPLETED") return { elapsedMinutes, minutesSinceConfirmed, health: "DONE", responsible, safeActions: [] };
  if (!r.ownerId && !r.ownerRole) return { elapsedMinutes, minutesSinceConfirmed, health: "NO_OWNER", responsible: { ownerId: null, ownerRole }, safeActions: ["REASSIGN_OWNER"] };
  if (r.state === "DECLINED") return { elapsedMinutes, minutesSinceConfirmed, health: "DECLINED_NEEDS_ACTION", responsible, safeActions: ["REROUTE_TO_ANOTHER_RECIPIENT", "CONTACT_PATIENT", "REASSIGN_OWNER"] };
  if (r.state === "EXPIRED") return { elapsedMinutes, minutesSinceConfirmed, health: "EXPIRED_NEEDS_ACTION", responsible, safeActions: ["REROUTE_TO_ANOTHER_RECIPIENT", "CONTACT_PATIENT"] };
  if (r.state === "SENT") {
    const over = now.getTime() - r.sentAt.getTime() > r.acceptWithinHours * H;
    return { elapsedMinutes, minutesSinceConfirmed, health: over ? "AWAITING_ACCEPTANCE_OVERDUE" : "ON_TRACK", responsible, safeActions: over ? ["RESEND_SAME_MESSAGE", "RECORD_PHONE_CONFIRMATION", "REROUTE_TO_ANOTHER_RECIPIENT", "REASSIGN_OWNER"] : [] };
  }
  // ACCEPTED: progress is measured from the last confirmation
  const since = r.lastConfirmedAt ?? r.sentAt;
  const stale = now.getTime() - since.getTime() > r.progressWithinHours * H;
  return { elapsedMinutes, minutesSinceConfirmed, health: stale ? "STALE_AFTER_ACCEPT" : "ON_TRACK", responsible, safeActions: stale ? ["ASK_FOR_UPDATE", "RECORD_PHONE_CONFIRMATION", "REASSIGN_OWNER", "CLOSE_AS_DONE_ELSEWHERE"] : [] };
}

/** Whether the actor may run a corrective action on a handoff of this branch. Close and reroute need their own permission on top of branch scope. */
export function canCorrect(action: CorrectiveAction, branchId: string, actor: { branchIds: readonly string[]; permissions: readonly string[] }): boolean {
  return actor.branchIds.includes(branchId) && actor.permissions.includes(ACTION_PERMISSION[action]);
}
