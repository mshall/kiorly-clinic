import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException, InternalServerErrorException, NotFoundException } from "@nestjs/common";
import { DEFAULT_DLQ_RETENTION_DAYS, INBOUND_DLQ_MAX_ATTEMPTS, dlqRetentionDays, inboundDlqEnabled, isDeadLetterCandidate, nextInboundState, openEnvelope, safeErrorText, sealEnvelope } from "./inbound-dead-letter.service";

describe("E46 inbound dead-letter rules (pure)", () => {
  it("is off unless INBOUND_DLQ_ENABLED is exactly 'true'", () => {
    assert.equal(inboundDlqEnabled({}), false);
    for (const v of ["1", "TRUE", "yes", ""]) assert.equal(inboundDlqEnabled({ INBOUND_DLQ_ENABLED: v }), false);
    assert.equal(inboundDlqEnabled({ INBOUND_DLQ_ENABLED: "true" }), true);
  });
  it("only unexpected failures are candidates; 4xx rejections are not", () => {
    assert.equal(isDeadLetterCandidate(new Error("db down")), true);
    assert.equal(isDeadLetterCandidate(new InternalServerErrorException()), true);
    assert.equal(isDeadLetterCandidate(new BadRequestException()), false);
    assert.equal(isDeadLetterCandidate(new NotFoundException()), false);
  });
  it("goes DEAD exactly at the attempt limit", () => {
    assert.equal(nextInboundState(INBOUND_DLQ_MAX_ATTEMPTS - 1), "FAILED");
    assert.equal(nextInboundState(INBOUND_DLQ_MAX_ATTEMPTS), "DEAD");
  });
  it("error text is one short line without a stack", () => {
    const e = new Error(`bad\nthing ${"x".repeat(900)}`);
    const t = safeErrorText(e);
    assert.ok(t.length <= 500 && !t.includes("\n") && !t.includes(" at "));
  });
});

describe("E46 envelope encryption and retention (W340, pure)", () => {
  const env = { type: "LabCriticalEscalated", data: { orderId: "ord-123", alertId: "al-9", patientName: "Test Patient" } };
  it("seals the envelope with no plaintext, opens it for the same tenant and event key only", () => {
    const sealed = sealEnvelope("t1", "k1", env);
    const text = JSON.stringify(sealed);
    for (const leak of ["ord-123", "al-9", "Test Patient", "LabCriticalEscalated"]) assert.ok(!text.includes(leak), leak);
    assert.deepEqual(openEnvelope("t1", "k1", sealed), env);
    assert.equal(openEnvelope("t2", "k1", sealed), undefined);
    assert.equal(openEnvelope("t1", "k2", sealed), undefined);
    const tampered = { ...(sealed as { sealed: string; ct: string }), ct: (sealed as { ct: string }).ct.slice(0, -4) + "AAAA" };
    assert.equal(openEnvelope("t1", "k1", tampered), undefined);
  });
  it("two seals of the same envelope differ (random IV); legacy plain JSON and the oversize placeholder pass through", () => {
    assert.notEqual(JSON.stringify(sealEnvelope("t1", "k1", env)), JSON.stringify(sealEnvelope("t1", "k1", env)));
    assert.deepEqual(openEnvelope("t1", "k1", env), env);
    const placeholder = { truncated: true, bytes: 999999 };
    assert.deepEqual(sealEnvelope("t1", "k1", placeholder), placeholder);
  });
  it("retention defaults to 30 days, is clamped to 1..365 and ignores junk", () => {
    assert.equal(dlqRetentionDays({}), DEFAULT_DLQ_RETENTION_DAYS);
    assert.equal(dlqRetentionDays({ INBOUND_DLQ_RETENTION_DAYS: "7" }), 7);
    assert.equal(dlqRetentionDays({ INBOUND_DLQ_RETENTION_DAYS: "9999" }), 365);
    for (const v of ["0", "-3", "abc", ""]) assert.equal(dlqRetentionDays({ INBOUND_DLQ_RETENTION_DAYS: v }), DEFAULT_DLQ_RETENTION_DAYS);
  });
});
