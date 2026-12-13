/**
 * Deterministic revenue recovery queue (V5 P1). Unused slot / no-show / outstanding balance.
 * One queue item per source event (unique attribution). Re-ingest is idempotent. No AI, no I/O.
 */

import { V5_MIGRATION_RECOVERY_FLAG, scopeToTenant } from "./csv-import-preview.core";

export type RecoveryKind = "UNUSED_SLOT" | "NO_SHOW" | "OUTSTANDING_BALANCE";

export interface RecoverySourceEvent {
  tenantId: string;
  kind: RecoveryKind;
  /** Stable id of the originating appointment, invoice, or slot hold. */
  sourceEventId: string;
  amountMinor: number;
  currency: string;
  occurredAt: Date;
}

export interface RecoveryItem {
  tenantId: string;
  kind: RecoveryKind;
  sourceEventId: string;
  attributionId: string;
  amountMinor: number;
  currency: string;
  occurredAt: Date;
}

const KIND_RANK: Record<RecoveryKind, number> = {
  OUTSTANDING_BALANCE: 0,
  NO_SHOW: 1,
  UNUSED_SLOT: 2,
};

export function attributionId(e: Pick<RecoverySourceEvent, "tenantId" | "kind" | "sourceEventId">): string {
  return `${e.tenantId}:${e.kind}:${e.sourceEventId}`;
}

export function ingestRecoveryEvents(
  tenantId: string,
  events: readonly RecoverySourceEvent[],
  existing: readonly RecoveryItem[],
  flagEnabled: boolean,
): { created: RecoveryItem[]; skippedDuplicate: number; queue: RecoveryItem[] } {
  if (!flagEnabled) throw Object.assign(new Error("FEATURE_DISABLED"), { code: "FEATURE_DISABLED", key: V5_MIGRATION_RECOVERY_FLAG });
  const scopedExisting = scopeToTenant(tenantId, existing);
  const seen = new Set(scopedExisting.map((i) => i.attributionId));
  const created: RecoveryItem[] = [];
  let skippedDuplicate = 0;
  for (const e of events) {
    if (e.tenantId !== tenantId) throw Object.assign(new Error("TENANT_MISMATCH"), { code: "TENANT_MISMATCH" });
    const id = attributionId(e);
    if (seen.has(id)) {
      skippedDuplicate++;
      continue;
    }
    seen.add(id);
    created.push({
      tenantId: e.tenantId,
      kind: e.kind,
      sourceEventId: e.sourceEventId,
      attributionId: id,
      amountMinor: e.amountMinor,
      currency: e.currency,
      occurredAt: e.occurredAt,
    });
  }
  const queue = orderQueue([...scopedExisting, ...created]);
  return { created, skippedDuplicate, queue };
}

/** Deterministic: money first, then no-show, then unused slots; same kind by time then attribution id. */
export function orderQueue(items: readonly RecoveryItem[]): RecoveryItem[] {
  return [...items].sort((a, b) => {
    const k = KIND_RANK[a.kind] - KIND_RANK[b.kind];
    if (k !== 0) return k;
    const t = a.occurredAt.getTime() - b.occurredAt.getTime();
    if (t !== 0) return t;
    return a.attributionId.localeCompare(b.attributionId);
  });
}

export function previewRecoveryQueue(tenantId: string, items: readonly RecoveryItem[]): RecoveryItem[] {
  return orderQueue(scopeToTenant(tenantId, items));
}
