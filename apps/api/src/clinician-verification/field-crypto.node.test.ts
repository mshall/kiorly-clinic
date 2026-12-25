import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createDecipheriv, scryptSync } from "node:crypto";
import { ServiceUnavailableException } from "@nestjs/common";
import { decryptClinicianNationalId, encryptClinicianNationalId, sealClinicianNationalIdForRequest } from "./field-crypto";

describe("ON-03 clinician PII crypto", () => {
  it("round-trips national ID in dev mode", () => {
    const plain = "29901011234567";
    const enc = encryptClinicianNationalId(plain);
    assert.notEqual(enc, plain);
    assert.equal(decryptClinicianNationalId(enc), plain);
  });

  it("returns null for empty ciphertext", () => {
    assert.equal(decryptClinicianNationalId(""), null);
    assert.equal(decryptClinicianNationalId(undefined), null);
  });

  it("decrypts data written before the explicit authTagLength change (same wire format), and rejects tampering", () => {
    const enc = encryptClinicianNationalId("29901011234567");
    // Independent legacy-style decrypt (no authTagLength option) must agree with the hardened path: format is unchanged.
    const buf = Buffer.from(enc, "base64");
    const key = scryptSync("kiorly-dev-clinician-pii", "kiorly-clinician-pii-v1", 32);
    const d = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    assert.equal(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8"), "29901011234567");
    const flipped = Buffer.from(buf); flipped[flipped.length - 1] ^= 1;
    assert.throws(() => decryptClinicianNationalId(flipped.toString("base64")));
    const badTag = Buffer.from(buf); badTag[13] ^= 1;
    assert.throws(() => decryptClinicianNationalId(badTag.toString("base64")));
  });

  it("W535: without the key in production the request fails closed with a clear 503, never a bare 500", () => {
    const prevEnv = process.env.NODE_ENV;
    const prevKey = process.env.CLINICIAN_PII_ENCRYPTION_KEY;
    try {
      process.env.NODE_ENV = "production";
      delete process.env.CLINICIAN_PII_ENCRYPTION_KEY;
      assert.throws(
        () => sealClinicianNationalIdForRequest("29901011234567"),
        (e: unknown) => e instanceof ServiceUnavailableException && JSON.stringify((e as ServiceUnavailableException).getResponse()).includes("CLINICIAN_PII_KEY_NOT_CONFIGURED") && !JSON.stringify((e as ServiceUnavailableException).getResponse()).includes("29901011234567"),
      );
      // with a key the same call seals (synthetic key and value)
      process.env.CLINICIAN_PII_ENCRYPTION_KEY = "ab".repeat(32);
      const sealed = sealClinicianNationalIdForRequest("29901011234567");
      assert.equal(decryptClinicianNationalId(sealed), "29901011234567");
    } finally {
      if (prevEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = prevEnv;
      if (prevKey === undefined) delete process.env.CLINICIAN_PII_ENCRYPTION_KEY; else process.env.CLINICIAN_PII_ENCRYPTION_KEY = prevKey;
    }
  });
});
