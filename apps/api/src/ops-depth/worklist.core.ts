/**
 * Depth Master 12.2 (slice L): one shared worklist standard. Pure, no I/O, no AI: explicit rules only.
 *
 * Every worklist row carries an owner, a due time, a priority and a reason code. A query supports search (Arabic and English, Arabic digits,
 * Egyptian phone forms), filters, a deterministic order, pagination, and returns a typed state so the screen can show a useful empty or error
 * state instead of a blank table. Bulk actions are two steps: a PREVIEW that says exactly which rows would change and which are skipped and why,
 * then an APPLY that must present the preview's hash (so a stale preview cannot be applied) and an idempotency key (so a double click or a retry
 * changes nothing twice). Money-moving and clinical actions are never bulk.
 */

export type Priority = "URGENT" | "HIGH" | "NORMAL" | "LOW";
export const PRIORITY_RANK: Record<Priority, number> = { URGENT: 0, HIGH: 1, NORMAL: 2, LOW: 3 };

export interface WorkItem {
  id: string;
  /** Source-specific kind, for example UNCONFIRMED_VISIT. */
  kind: string;
  branchId: string;
  status: "OPEN" | "DONE" | "DECLINED" | "SNOOZED";
  priority: Priority;
  /** Machine-readable reason code; the screen maps it to Arabic and English text. */
  reason: string;
  ownerId: string | null;
  ownerRole: string | null;
  dueAt: Date | null;
  /** Searchable text: names, record numbers, phone numbers. Never rendered by this module. */
  searchable: string[];
  /** Where the row opens. Every row must have one (no dead drill-down). */
  drilldown: { route: string; params: Record<string, string> } | null;
  /** Optimistic concurrency token of the underlying record. */
  version: number;
}

export interface Actor {
  userId: string;
  role: string;
  /** Branches the actor may see. Empty means none (never "all"). */
  branchIds: readonly string[];
  permissions: readonly string[];
}

export interface WorklistFilters {
  kinds?: readonly string[];
  priorities?: readonly Priority[];
  ownerId?: string;
  unassigned?: boolean;
  overdue?: boolean;
  branchId?: string;
  statuses?: readonly WorkItem["status"][];
}

export interface WorklistQuery {
  search?: string;
  filters?: WorklistFilters;
  page?: number;
  pageSize?: number;
  now: Date;
}

export type WorklistState = "OK" | "EMPTY_NO_WORK" | "EMPTY_FILTERED" | "FORBIDDEN" | "ERROR";

export interface WorklistResult {
  state: WorklistState;
  items: Array<WorkItem & { overdue: boolean; minutesOverdue: number }>;
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  /** Filters or search the screen offers to clear when the state is EMPTY_FILTERED. */
  clearable: string[];
  errorCode?: string;
}

export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 25;

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/** Normalises text for matching: digits, Arabic letter variants, diacritics, tatweel, case, spacing. Egyptian phones collapse to the 10 national digits. */
export function normalizeSearch(input: string): string {
  let s = input.normalize("NFKC");
  s = s.replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d))).replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)));
  s = s.replace(/[ً-ٰٟـ]/g, "");
  s = s.replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي");
  s = s.toLowerCase().replace(/\s+/g, " ").trim();
  // a phone typed as +20 10 1234 5678, 0020..., 010... or 10... compares as 1012345678
  const digitsOnly = s.replace(/[\s\-().+]/g, "");
  if (/^\d{9,14}$/.test(digitsOnly)) {
    if (digitsOnly.startsWith("0020")) return digitsOnly.slice(4);
    if (digitsOnly.startsWith("20") && digitsOnly.length === 12) return digitsOnly.slice(2);
    if (digitsOnly.startsWith("0") && digitsOnly.length === 11) return digitsOnly.slice(1);
    return digitsOnly;
  }
  return s;
}

function matchesSearch(item: WorkItem, needle: string): boolean {
  if (!needle) return true;
  const phoneLike = /^\d{7,}$/.test(needle);
  return item.searchable.some((raw) => {
    const hay = normalizeSearch(raw);
    return phoneLike ? hay.includes(needle) || hay.replace(/\D/g, "").includes(needle) : hay.includes(needle);
  });
}

export function isOverdue(item: Pick<WorkItem, "status" | "dueAt">, now: Date): boolean {
  return item.status === "OPEN" && item.dueAt !== null && item.dueAt.getTime() < now.getTime();
}

/** Deterministic order: overdue first, then priority, then earliest due, then id. */
export function compareWork(a: WorkItem, b: WorkItem, now: Date): number {
  const oa = isOverdue(a, now) ? 0 : 1;
  const ob = isOverdue(b, now) ? 0 : 1;
  if (oa !== ob) return oa - ob;
  if (a.priority !== b.priority) return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  const da = a.dueAt?.getTime() ?? Number.POSITIVE_INFINITY;
  const db = b.dueAt?.getTime() ?? Number.POSITIVE_INFINITY;
  if (da !== db) return da - db;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Rows the actor may see at all: the branch boundary is applied before search, filters and counts, so totals never leak other branches. */
export function visibleTo(items: readonly WorkItem[], actor: Actor): WorkItem[] {
  const allowed = new Set(actor.branchIds);
  return items.filter((i) => allowed.has(i.branchId));
}

export function queryWorklist(source: readonly WorkItem[] | Error, actor: Actor, q: WorklistQuery): WorklistResult {
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(q.pageSize ?? DEFAULT_PAGE_SIZE)));
  const base: WorklistResult = { state: "OK", items: [], total: 0, page: 1, pageSize, pageCount: 0, clearable: [] };
  if (source instanceof Error) return { ...base, state: "ERROR", errorCode: "SOURCE_UNAVAILABLE" };
  if (actor.branchIds.length === 0) return { ...base, state: "FORBIDDEN", errorCode: "NO_BRANCH_SCOPE" };
  const f = q.filters ?? {};
  if (f.branchId && !actor.branchIds.includes(f.branchId)) return { ...base, state: "FORBIDDEN", errorCode: "BRANCH_NOT_PERMITTED" };

  const scoped = visibleTo(source, actor);
  const needle = normalizeSearch(q.search ?? "");
  const statuses = f.statuses ?? ["OPEN"];
  const filtered = scoped.filter((i) => {
    if (!statuses.includes(i.status)) return false;
    if (f.kinds?.length && !f.kinds.includes(i.kind)) return false;
    if (f.priorities?.length && !f.priorities.includes(i.priority)) return false;
    if (f.branchId && i.branchId !== f.branchId) return false;
    if (f.ownerId && i.ownerId !== f.ownerId) return false;
    if (f.unassigned && i.ownerId !== null) return false;
    if (f.overdue && !isOverdue(i, q.now)) return false;
    return matchesSearch(i, needle);
  });
  filtered.sort((a, b) => compareWork(a, b, q.now));

  const total = filtered.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pageCount, Math.max(1, Math.floor(q.page ?? 1)));
  const slice = filtered.slice((page - 1) * pageSize, page * pageSize).map((i) => ({
    ...i,
    overdue: isOverdue(i, q.now),
    minutesOverdue: isOverdue(i, q.now) ? Math.floor((q.now.getTime() - (i.dueAt as Date).getTime()) / 60_000) : 0,
  }));

  if (total === 0) {
    const hadWork = scoped.some((i) => i.status === "OPEN");
    const clearable = [needle ? "search" : "", ...Object.entries(f).filter(([, v]) => v !== undefined && v !== false && !(Array.isArray(v) && v.length === 0)).map(([k]) => k)].filter(Boolean);
    return { ...base, state: hadWork && clearable.length ? "EMPTY_FILTERED" : "EMPTY_NO_WORK", clearable, page: 1, pageCount: 1 };
  }
  return { ...base, items: slice, total, page, pageCount };
}

// ---------------------------------------------------------------- bulk actions

export type BulkAction = "ASSIGN" | "SNOOZE" | "MARK_DONE" | "RETRY_SEND";

interface BulkRule {
  permission: string;
  needsReason: boolean;
  /** Kinds the action may touch. Anything not listed is skipped with NOT_BULK_ELIGIBLE. */
  kinds: readonly string[] | "ANY_NON_FINANCIAL";
  /** Priorities the action must not touch in bulk (an URGENT row is looked at by a person). */
  excludePriorities: readonly Priority[];
}

/** Financial kinds (refunds, balances) and clinical report review are never bulk-closed or snoozed: they need a person and a reason on the single row. */
export const NEVER_BULK_KINDS: readonly string[] = ["PENDING_REFUND", "UNPAID_BALANCE", "OVERDUE_REPORT"];

export const BULK_RULES: Record<BulkAction, BulkRule> = {
  ASSIGN: { permission: "worklist.assign", needsReason: false, kinds: "ANY_NON_FINANCIAL", excludePriorities: [] },
  SNOOZE: { permission: "worklist.snooze", needsReason: true, kinds: "ANY_NON_FINANCIAL", excludePriorities: ["URGENT"] },
  MARK_DONE: { permission: "worklist.close", needsReason: true, kinds: ["UNCONFIRMED_VISIT", "UNFILLED_ORDER"], excludePriorities: ["URGENT"] },
  RETRY_SEND: { permission: "worklist.retry", needsReason: false, kinds: ["FAILED_REMINDER", "HANDOFF_NOTIFICATION_FAILED"], excludePriorities: [] },
};

export type SkipReason = "NOT_FOUND" | "OUT_OF_SCOPE" | "NOT_OPEN" | "NOT_BULK_ELIGIBLE" | "PRIORITY_EXCLUDED" | "ALREADY_THIS_STATE" | "DUPLICATE_SELECTION";

export interface BulkPreview {
  action: BulkAction;
  allowed: boolean;
  denied?: "MISSING_PERMISSION" | "REASON_REQUIRED" | "NOTHING_ELIGIBLE" | "TOO_MANY";
  eligible: Array<{ id: string; version: number }>;
  skipped: Array<{ id: string; reason: SkipReason }>;
  /** Presented back to apply: binds the apply to exactly this preview and these row versions. */
  hash: string;
}

export const MAX_BULK = 200;

/** Small stable hash (FNV-1a 32 bit, hex). Binding, not security: it detects a changed preview, it does not authenticate anyone. */
export function stableHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export function previewBulk(source: readonly WorkItem[], actor: Actor, action: BulkAction, ids: readonly string[], opts: { assigneeId?: string; reason?: string } = {}): BulkPreview {
  const rule = BULK_RULES[action];
  const mk = (p: Partial<BulkPreview>): BulkPreview => {
    const eligible = p.eligible ?? [];
    return { action, allowed: false, eligible, skipped: p.skipped ?? [], ...p, hash: stableHash(`${action}|${opts.assigneeId ?? ""}|${eligible.map((e) => `${e.id}@${e.version}`).join(",")}`) };
  };
  if (!actor.permissions.includes(rule.permission)) return mk({ denied: "MISSING_PERMISSION" });
  if (ids.length > MAX_BULK) return mk({ denied: "TOO_MANY" });
  if (rule.needsReason && !(opts.reason ?? "").trim()) return mk({ denied: "REASON_REQUIRED" });
  const byId = new Map(source.map((i) => [i.id, i]));
  const allowedBranches = new Set(actor.branchIds);
  const seen = new Set<string>();
  const eligible: BulkPreview["eligible"] = [];
  const skipped: BulkPreview["skipped"] = [];
  for (const id of ids) {
    if (seen.has(id)) { skipped.push({ id, reason: "DUPLICATE_SELECTION" }); continue; }
    seen.add(id);
    const row = byId.get(id);
    // a row of another branch is reported exactly like a missing one, never as "exists elsewhere"
    if (!row || !allowedBranches.has(row.branchId)) { skipped.push({ id, reason: row ? "OUT_OF_SCOPE" : "NOT_FOUND" }); continue; }
    if (row.status !== "OPEN") { skipped.push({ id, reason: "NOT_OPEN" }); continue; }
    const kindOk = rule.kinds === "ANY_NON_FINANCIAL" ? !NEVER_BULK_KINDS.includes(row.kind) : rule.kinds.includes(row.kind);
    if (!kindOk) { skipped.push({ id, reason: "NOT_BULK_ELIGIBLE" }); continue; }
    if (rule.excludePriorities.includes(row.priority)) { skipped.push({ id, reason: "PRIORITY_EXCLUDED" }); continue; }
    if (action === "ASSIGN" && row.ownerId === opts.assigneeId) { skipped.push({ id, reason: "ALREADY_THIS_STATE" }); continue; }
    eligible.push({ id, version: row.version });
  }
  if (eligible.length === 0) return mk({ denied: "NOTHING_ELIGIBLE", eligible, skipped });
  return mk({ allowed: true, eligible, skipped });
}

export interface BulkOutcome { applied: string[]; conflicts: string[]; replayed: boolean }
export type IdempotencyLedger = Map<string, BulkOutcome>;

/**
 * Applies a previewed bulk action. A repeated idempotency key returns the first outcome and writes nothing. A row whose version moved since the preview
 * is reported as a conflict and left untouched (no silent overwrite). The caller persists `applied` inside one transaction.
 */
export function applyBulk(
  preview: BulkPreview,
  presentedHash: string,
  idempotencyKey: string,
  currentVersions: ReadonlyMap<string, number>,
  ledger: IdempotencyLedger,
): BulkOutcome | { error: "PREVIEW_STALE" | "NOT_ALLOWED" | "KEY_REQUIRED" } {
  if (!idempotencyKey.trim()) return { error: "KEY_REQUIRED" };
  const prior = ledger.get(idempotencyKey);
  if (prior) return { ...prior, replayed: true };
  if (!preview.allowed) return { error: "NOT_ALLOWED" };
  if (presentedHash !== preview.hash) return { error: "PREVIEW_STALE" };
  const applied: string[] = [];
  const conflicts: string[] = [];
  for (const e of preview.eligible) (currentVersions.get(e.id) === e.version ? applied : conflicts).push(e.id);
  const outcome: BulkOutcome = { applied, conflicts, replayed: false };
  ledger.set(idempotencyKey, outcome);
  return outcome;
}

// ---------------------------------------------------------------- drafts and controls

export interface Draft<T> { key: string; baseVersion: number; value: T; savedAt: Date }

/** A draft survives a reload; if the record moved on while it was kept, the draft is returned as a conflict, never applied silently and never dropped. */
export function restoreDraft<T>(draft: Draft<T> | undefined, serverVersion: number, now: Date, maxAgeHours = 72): { kind: "NONE" } | { kind: "RESTORED"; value: T } | { kind: "CONFLICT"; value: T; draftBase: number; serverVersion: number } | { kind: "EXPIRED" } {
  if (!draft) return { kind: "NONE" };
  if (now.getTime() - draft.savedAt.getTime() > maxAgeHours * 3_600_000) return { kind: "EXPIRED" };
  if (draft.baseVersion !== serverVersion) return { kind: "CONFLICT", value: draft.value, draftBase: draft.baseVersion, serverVersion };
  return { kind: "RESTORED", value: draft.value };
}

export interface ControlSpec { id: string; handler?: string; disabled?: boolean; disabledReason?: string; shortcut?: string }

/** "No dead controls": a control needs a handler, or must be explicitly disabled with a reason the user can read. Shortcuts must not collide. */
export function auditControls(controls: readonly ControlSpec[]): { dead: string[]; shortcutCollisions: string[][] } {
  const dead = controls.filter((c) => !c.handler && !(c.disabled && c.disabledReason)).map((c) => c.id);
  const byKey = new Map<string, string[]>();
  for (const c of controls) if (c.shortcut) byKey.set(c.shortcut.toLowerCase(), [...(byKey.get(c.shortcut.toLowerCase()) ?? []), c.id]);
  return { dead, shortcutCollisions: [...byKey.values()].filter((v) => v.length > 1) };
}

/** Reception keyboard map: every common desk action reachable without a mouse. */
export const RECEPTION_CONTROLS: readonly ControlSpec[] = [
  { id: "focus-search", handler: "focusSearch", shortcut: "/" },
  { id: "new-walk-in", handler: "openWalkIn", shortcut: "n" },
  { id: "check-in", handler: "checkInSelected", shortcut: "c" },
  { id: "call-next", handler: "callNext", shortcut: "j" },
  { id: "assign-to-me", handler: "assignToMe", shortcut: "a" },
  { id: "open-row", handler: "openDrilldown", shortcut: "Enter" },
  { id: "next-page", handler: "nextPage", shortcut: "]" },
  { id: "prev-page", handler: "prevPage", shortcut: "[" },
  { id: "clear-filters", handler: "clearFilters", shortcut: "Escape" },
  { id: "bulk-refund", disabled: true, disabledReason: "REFUNDS_ONE_AT_A_TIME" },
];
