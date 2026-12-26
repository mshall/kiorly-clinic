/**
 * D-FIN-PERIOD-CLOSE-1 U2: hash-chained PeriodTransition audit rows.
 * Reuses the engines audit-chain helpers (GENESIS, chainStep, stableJson) and implements no second hash algorithm.
 * One chain per (tenantId, ledgerId); seq is monotonic per chain and assigned INSIDE the period:<ledgerId> lock, so two
 * concurrent writers can never share a seq or a hashPrev.
 */
import { createHash, randomUUID } from "node:crypto";
import { auditChain } from "@kiorly/engines";

export const GENESIS = auditChain.GENESIS;

export type PeriodTransitionDecision = "ALLOWED" | "REFUSED" | "WOULD_REFUSE";

export type TransitionAuditInput = {
  tenantId: string;
  ledgerId: string;
  periodId: string | null;
  kind: string | null;
  event: string;
  fromState: string | null;
  toState: string | null;
  decision: PeriodTransitionDecision;
  code: string | null;
  actorId: string;
  actorRole: string;
  reason: string | null;
  idempotencyKey: string | null;
  requestFingerprint: string | null;
  version: number;
  readinessRunId?: string | null;
  approvalId?: string | null;
  requestId?: string | null;
  writeSite?: string | null;
  mode?: string | null;
  at: Date;
};

export type PeriodTransitionRow = TransitionAuditInput & {
  id: string;
  seq: number;
  hashPrev: string;
  hash: string;
};

/** Canonical hash-row fields (meta) shared by writer and verifier so the chain is recomputable from the stored columns. */
function metaOf(r: Omit<PeriodTransitionRow, "hash" | "hashPrev" | "id" | "tenantId" | "actorId" | "at"> | PeriodTransitionRow) {
  return {
    ledgerId: r.ledgerId,
    periodId: r.periodId ?? null,
    kind: r.kind ?? null,
    event: r.event,
    fromState: r.fromState ?? null,
    toState: r.toState ?? null,
    decision: r.decision,
    code: r.code ?? null,
    actorRole: r.actorRole,
    reason: r.reason ?? null,
    idempotencyKey: r.idempotencyKey ?? null,
    requestFingerprint: r.requestFingerprint ?? null,
    version: r.version,
    seq: r.seq,
    readinessRunId: r.readinessRunId ?? null,
    approvalId: r.approvalId ?? null,
    requestId: r.requestId ?? null,
    writeSite: r.writeSite ?? null,
    mode: r.mode ?? null,
  };
}

export function transitionChainRow(r: Pick<PeriodTransitionRow, "id" | "tenantId" | "actorId" | "at" | "event" | "decision" | "ledgerId" | "periodId" | "kind" | "fromState" | "toState" | "code" | "actorRole" | "reason" | "idempotencyKey" | "requestFingerprint" | "version" | "seq" | "readinessRunId" | "approvalId" | "requestId" | "writeSite" | "mode">): auditChain.ChainRow {
  return {
    id: r.id,
    orgId: r.tenantId,
    actorId: r.actorId,
    action: `${r.event}:${r.decision}`,
    entityType: "PeriodTransition",
    entityId: r.id,
    meta: metaOf(r as PeriodTransitionRow),
    at: r.at,
  };
}

/** Build the next chained row. prevHash = GENESIS for the first row of the ledger chain. */
export function buildTransitionAuditRow(prevHash: string, prevSeq: number, input: TransitionAuditInput & { id?: string }): PeriodTransitionRow {
  if (!input.actorId || !input.actorId.trim()) throw new Error("ACTOR_REQUIRED");
  if (!Number.isInteger(prevSeq) || prevSeq < 0) throw new Error("INVALID_SEQ");
  const id = input.id ?? randomUUID();
  const seq = prevSeq + 1;
  const hashPrev = prevHash || GENESIS;
  const base: PeriodTransitionRow = { ...input, id, seq, hashPrev, hash: "" };
  const hash = auditChain.chainStep(hashPrev, transitionChainRow(base));
  return { ...base, hash };
}

export type ChainVerifyResult = { ok: boolean; count: number; brokenAtSeq: number | null; reason: "HASH_PREV_MISMATCH" | "HASH_MISMATCH" | "SEQ_GAP" | null };

/** Recompute the chain from stored rows (ordered by seq). Any tampered field or missing row fails. */
export function verifyTransitionChain(rows: ReadonlyArray<PeriodTransitionRow>): ChainVerifyResult {
  let prev = GENESIS;
  let expectedSeq = 1;
  let count = 0;
  for (const r of rows) {
    if (r.seq !== expectedSeq) return { ok: false, count, brokenAtSeq: r.seq, reason: "SEQ_GAP" };
    if (r.hashPrev !== prev) return { ok: false, count, brokenAtSeq: r.seq, reason: "HASH_PREV_MISMATCH" };
    const computed = auditChain.chainStep(prev, transitionChainRow(r));
    if (computed !== r.hash) return { ok: false, count, brokenAtSeq: r.seq, reason: "HASH_MISMATCH" };
    prev = computed;
    expectedSeq += 1;
    count += 1;
  }
  return { ok: true, count, brokenAtSeq: null, reason: null };
}

/** Stable SHA-256 fingerprint of a figures/readiness object, using the engines stableJson canonicalisation. */
export function figuresFingerprint(figures: unknown): string {
  return createHash("sha256").update(auditChain.stableJson(figures)).digest("hex");
}
