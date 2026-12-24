/**
 * D-Y commercial terms: the persistence PORT of the subscription lifecycle and an in-memory adapter for synthetic tests.
 * A database adapter (additive migration, tenant-scoped primary keys, row-level isolation) is a later step; it must give the same guarantees:
 *  - every read and write is keyed by tenant; there is no method that crosses tenants;
 *  - `commit` is ATOMIC: subscription row, audit rows and the idempotency record are stored together or not at all;
 *  - optimistic concurrency: a commit whose `expectedVersion` is not the stored version fails with VersionConflict and changes nothing;
 *  - audit rows are append-only and idempotency records are never rewritten.
 */
import type { AuditEntry, CommandResult, CommercialSubscription } from "./lifecycle";

export class VersionConflict extends Error {
  constructor() { super("subscription version conflict"); this.name = "VersionConflict"; }
}

export interface CommitInput {
  subscription: CommercialSubscription;
  /** The version the writer read (null when creating). */
  expectedVersion: number | null;
  audit: Array<Omit<AuditEntry, "seq">>;
  commandId: string;
  fingerprint: string;
  result: CommandResult;
}

export interface CommercialSubscriptionStore {
  get(tenantId: string, subscriptionId: string): Promise<CommercialSubscription | null>;
  audit(tenantId: string, subscriptionId: string): Promise<readonly AuditEntry[]>;
  getResult(tenantId: string, commandId: string): Promise<{ fingerprint: string; result: CommandResult } | null>;
  commit(tenantId: string, input: CommitInput): Promise<void>;
}

export class InMemoryCommercialStore implements CommercialSubscriptionStore {
  private subs = new Map<string, CommercialSubscription>();
  private auditRows = new Map<string, AuditEntry[]>();
  private results = new Map<string, { fingerprint: string; result: CommandResult }>();
  /** Test seam: runs just before a commit checks the version (simulates a concurrent writer). */
  beforeCommit?: () => void;

  private key = (tenantId: string, id: string) => JSON.stringify([tenantId, id]);

  async get(tenantId: string, subscriptionId: string): Promise<CommercialSubscription | null> {
    const s = this.subs.get(this.key(tenantId, subscriptionId));
    return s ? structuredClone(s) : null;
  }
  async audit(tenantId: string, subscriptionId: string): Promise<readonly AuditEntry[]> {
    return structuredClone(this.auditRows.get(this.key(tenantId, subscriptionId)) ?? []);
  }
  async getResult(tenantId: string, commandId: string) {
    const r = this.results.get(this.key(tenantId, commandId));
    return r ? structuredClone(r) : null;
  }
  async commit(tenantId: string, input: CommitInput): Promise<void> {
    const sub = input.subscription;
    if (sub.tenantId !== tenantId) throw new Error("tenant mismatch on commit");
    this.beforeCommit?.();
    const k = this.key(tenantId, sub.id);
    const current = this.subs.get(k);
    if ((current?.version ?? null) !== input.expectedVersion) throw new VersionConflict();
    const rows = this.auditRows.get(k) ?? [];
    const next = input.audit.map((a, i) => ({ ...a, seq: rows.length + i + 1 }));
    this.subs.set(k, structuredClone(sub));
    this.auditRows.set(k, [...rows, ...structuredClone(next)]);
    this.results.set(this.key(tenantId, input.commandId), structuredClone({ fingerprint: input.fingerprint, result: input.result }));
  }

  /** Test seam: another writer changed the row. */
  forceBump(tenantId: string, subscriptionId: string): void {
    const s = this.subs.get(this.key(tenantId, subscriptionId));
    if (s) this.subs.set(this.key(tenantId, subscriptionId), { ...s, version: s.version + 1 });
  }
}
