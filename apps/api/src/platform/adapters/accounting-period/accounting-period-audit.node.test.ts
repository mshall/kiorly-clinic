import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { auditChain, accountingPeriod } from "@kiorly/engines";
import { GENESIS, buildTransitionAuditRow, figuresFingerprint, verifyTransitionChain, type TransitionAuditInput } from "./accounting-period-audit";

const at = new Date("2027-02-10T10:00:00.123Z");
const base: TransitionAuditInput = {
  tenantId: "t1",
  ledgerId: "c1",
  periodId: "p1",
  kind: "DAILY_OPERATIONAL",
  event: "SOFT_CLOSE",
  fromState: "OPEN",
  toState: "SOFT_CLOSED",
  decision: "ALLOWED",
  code: null,
  actorId: "u1",
  actorRole: "FINANCE_MANAGER",
  reason: null,
  idempotencyKey: "k1",
  requestFingerprint: "fp1",
  version: 2,
  at,
};

describe("PeriodTransition audit chain (engines audit-chain helpers, no second implementation)", () => {
  it("uses the engines GENESIS and chainStep: the first row chains from GENESIS with sha256 hex", () => {
    assert.equal(GENESIS, auditChain.GENESIS);
    assert.equal(GENESIS, "0".repeat(64));
    const row = buildTransitionAuditRow(GENESIS, 0, { ...base, id: "r1" });
    assert.equal(row.seq, 1);
    assert.equal(row.hashPrev, GENESIS);
    assert.match(row.hash, /^[0-9a-f]{64}$/);
    const expected = auditChain.chainStep(GENESIS, {
      id: "r1",
      orgId: "t1",
      actorId: "u1",
      action: "SOFT_CLOSE:ALLOWED",
      entityType: "PeriodTransition",
      entityId: "r1",
      meta: {
        ledgerId: "c1", periodId: "p1", kind: "DAILY_OPERATIONAL", event: "SOFT_CLOSE", fromState: "OPEN", toState: "SOFT_CLOSED",
        decision: "ALLOWED", code: null, actorRole: "FINANCE_MANAGER", reason: null, idempotencyKey: "k1", requestFingerprint: "fp1",
        version: 2, seq: 1, readinessRunId: null, approvalId: null, requestId: null, writeSite: null, mode: null,
      },
      at,
    });
    assert.equal(row.hash, expected);
  });

  it("chains rows: each hashPrev equals the previous hash and verification passes", () => {
    const r1 = buildTransitionAuditRow(GENESIS, 0, { ...base, id: "r1" });
    const r2 = buildTransitionAuditRow(r1.hash, r1.seq, { ...base, id: "r2", event: "SUBMIT_FOR_REVIEW", fromState: "SOFT_CLOSED", toState: "UNDER_REVIEW", decision: "REFUSED", code: "READINESS_NOT_STORED", actorRole: "ACCOUNTANT" });
    assert.equal(r2.seq, 2);
    assert.equal(r2.hashPrev, r1.hash);
    assert.deepEqual(verifyTransitionChain([r1, r2]), { ok: true, count: 2, brokenAtSeq: null, reason: null });
  });

  it("tampering with any field, the hash or missing a row fails verification", () => {
    const r1 = buildTransitionAuditRow(GENESIS, 0, { ...base, id: "r1" });
    const r2 = buildTransitionAuditRow(r1.hash, r1.seq, { ...base, id: "r2", event: "SUBMIT_FOR_REVIEW", decision: "ALLOWED" });
    assert.equal(verifyTransitionChain([{ ...r1, reason: "tampered" }, r2]).reason, "HASH_MISMATCH");
    assert.equal(verifyTransitionChain([{ ...r1, hash: "f".repeat(64) }, r2]).reason, "HASH_MISMATCH");
    assert.equal(verifyTransitionChain([r1, { ...r2, hashPrev: "f".repeat(64) }]).reason, "HASH_PREV_MISMATCH");
    assert.equal(verifyTransitionChain([r2]).reason, "SEQ_GAP");
    assert.equal(verifyTransitionChain([r1]).ok, true);
  });

  it("never accepts a blank actor", () => {
    assert.throws(() => buildTransitionAuditRow(GENESIS, 0, { ...base, actorId: "  " }), /ACTOR_REQUIRED/);
  });

  it("figuresFingerprint is stable under key order and changes with values", () => {
    const a = figuresFingerprint({ totals: { EGP: 100 }, checks: [{ b: 2, a: 1 }] });
    const b = figuresFingerprint({ checks: [{ a: 1, b: 2 }], totals: { EGP: 100 } });
    const c = figuresFingerprint({ totals: { EGP: 101 }, checks: [{ a: 1, b: 2 }] });
    assert.equal(a, b);
    assert.notEqual(a, c);
    assert.match(a, /^[0-9a-f]{64}$/);
  });

  it("idempotency uses engine checkIdempotency: NEW / REPLAY / IDEMPOTENCY_KEY_REUSED", () => {
    const fp = accountingPeriod.requestFingerprint({ event: "SOFT_CLOSE", state: "OPEN", expectedVersion: 1, reason: "why" });
    assert.equal(fp, accountingPeriod.requestFingerprint({ event: "SOFT_CLOSE", state: "OPEN", expectedVersion: 1, reason: "  why  " }));
    assert.equal(accountingPeriod.checkIdempotency(null, "k1", fp), "NEW");
    assert.equal(accountingPeriod.checkIdempotency({ key: "k1", fingerprint: fp }, "k1", fp), "REPLAY");
    assert.equal(accountingPeriod.checkIdempotency({ key: "k1", fingerprint: fp }, "k1", fp + "x"), "IDEMPOTENCY_KEY_REUSED");
  });
});
