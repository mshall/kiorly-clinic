import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException, InternalServerErrorException, NotFoundException } from "@nestjs/common";
import { DEFAULT_DLQ_RETENTION_DAYS, INBOUND_DLQ_MAX_ATTEMPTS, dlqRetentionDays, dlqLog, inboundDlqEnabled, isDeadLetterCandidate, nextInboundState, openEnvelope, resetDlqKeyWarning, safeErrorText, sealEnvelope } from "./inbound-dead-letter.service";

const KEY = "a".repeat(64);

describe("E46 inbound dead-letter rules (pure)", () => {
  it("default ON with the PHI cipher key; kill switch =false turns it off (founder order 26 Dec 2026)", () => {
    assert.equal(inboundDlqEnabled({ HOME_VISIT_ADDRESS_ENCRYPTION_KEY: KEY }), true);
    for (const v of ["true", "1", "yes", ""]) assert.equal(inboundDlqEnabled({ INBOUND_DLQ_ENABLED: v, HOME_VISIT_ADDRESS_ENCRYPTION_KEY: KEY }), true, v);
    for (const v of ["false", " FALSE "]) assert.equal(inboundDlqEnabled({ INBOUND_DLQ_ENABLED: v, HOME_VISIT_ADDRESS_ENCRYPTION_KEY: KEY }), false, v);
  });
  it("fails closed to OFF without a usable key, with one clear log line, never throwing", () => {
    const lines: string[] = [];
    const prev = dlqLog.warn; dlqLog.warn = (m) => { lines.push(m); }; resetDlqKeyWarning();
    try {
      for (const env of [{}, { HOME_VISIT_ADDRESS_ENCRYPTION_KEY: "" }, { HOME_VISIT_ADDRESS_ENCRYPTION_KEY: "tooshort" }, { INBOUND_DLQ_ENABLED: "true" }])
        assert.equal(inboundDlqEnabled(env), false);
      assert.equal(lines.length, 1, "logged once, not per call");
      assert.match(lines[0]!, /inbound dead-letter is OFF.*HOME_VISIT_ADDRESS_ENCRYPTION_KEY/);
      assert.ok(!lines[0]!.includes("tooshort"), "never prints a value");
      lines.length = 0;
      assert.equal(inboundDlqEnabled({ INBOUND_DLQ_ENABLED: "false" }), false);
      assert.equal(lines.length, 0, "kill switch off needs no warning");
    } finally { dlqLog.warn = prev; resetDlqKeyWarning(); }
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
