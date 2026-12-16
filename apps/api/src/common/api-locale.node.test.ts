import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validate } from "class-validator";
import { plainToInstance } from "class-transformer";
import { API_LOCALES, isApiLocale, resolveDocumentLocale, toApiLocale, toLegacyLocale } from "./api-locale";
import { renderSemanticError, semanticError } from "./semantic-error";
import { pickLocale } from "../patient-identity/invite-templates";
import { revenuePaymentKind } from "../revenue/revenue-payment-kind";
import { localizeIntegrationFailureResolution } from "../integrations/integration-failure-hints-i18n";
import { resolvePrescriptionHeaderDescription } from "./prescription-config";
import { PatchClinicDto } from "../clinics/dto/patch-clinic.dto";
import { CreateRegistrationInviteDto } from "../patient-identity/dto/invite.dto";

describe("W2-CL-API language registry", () => {
  it("accepts ar, en, fr, es and normalises regional tags", () => {
    assert.deepEqual([...API_LOCALES], ["ar", "en", "fr", "es"]);
    assert.equal(toApiLocale("fr-CA"), "fr");
    assert.equal(toApiLocale("es-419"), "es");
    assert.equal(toApiLocale("AR-EG"), "ar");
    assert.equal(toApiLocale("__proto__"), null);
    assert.equal(toApiLocale("../etc"), null);
    assert.equal(toApiLocale("x".repeat(100)), null);
    assert.equal(isApiLocale("de"), false);
  });
  it("older consumers get the approved source: fr and es become en, never Arabic by accident", () => {
    assert.equal(toLegacyLocale("fr"), "en");
    assert.equal(toLegacyLocale("es-MX"), "en");
    assert.equal(toLegacyLocale("ar"), "ar");
    assert.equal(toLegacyLocale(undefined), "ar");
    assert.equal(pickLocale("fr"), "en");
    assert.equal(pickLocale("ar"), "ar");
    assert.equal(pickLocale("en-GB"), "en");
    assert.equal(pickLocale(null), "ar");
  });
  it("recipient language is independent of staff language; stored document language wins", () => {
    assert.equal(resolveDocumentLocale({ recipient: "fr", clinicDefault: "ar" }), "fr");
    assert.equal(resolveDocumentLocale({ stored: "ar", recipient: "fr" }), "ar");
    assert.equal(resolveDocumentLocale({}), "ar");
  });
});

describe("W2-CL-API validators accept the four languages additively", () => {
  it("clinic default language", async () => {
    for (const ok of ["ar", "en", "fr", "es"]) assert.equal((await validate(plainToInstance(PatchClinicDto, { defaultLanguage: ok }))).length, 0, ok);
    assert.ok((await validate(plainToInstance(PatchClinicDto, { defaultLanguage: "de" }))).length > 0);
  });
  it("registration invite recipient locale", async () => {
    for (const ok of ["ar", "en", "fr", "es"]) assert.equal((await validate(plainToInstance(CreateRegistrationInviteDto, { channel: "SMS", locale: ok, expiresInHours: 24 }))).filter((e) => e.property === "locale").length, 0, ok);
    assert.ok((await validate(plainToInstance(CreateRegistrationInviteDto, { channel: "SMS", locale: "pt", expiresInHours: 24 }))).some((e) => e.property === "locale"));
  });
});

describe("W2-CL-API semantic error codes with typed interpolation", () => {
  it("renders the same code in four languages and keeps the English message in the payload", () => {
    const p = { supported: ["ar", "en", "fr", "es"] as const };
    assert.match(renderSemanticError("LOCALE_UNSUPPORTED", p, "fr"), /pas prise en charge/);
    assert.match(renderSemanticError("LOCALE_UNSUPPORTED", p, "es-MX"), /no es compatible/);
    assert.match(renderSemanticError("LOCALE_UNSUPPORTED", p, "ar"), /غير مدعومة/);
    assert.match(renderSemanticError("LOCALE_UNSUPPORTED", p, undefined), /not supported/);
    const e = semanticError("DOCUMENT_LANGUAGE_FIXED", { documentId: "INV-1", language: "ar" });
    const body = e.getResponse() as { code: string; params: { documentId: string }; message: string };
    assert.equal(body.code, "DOCUMENT_LANGUAGE_FIXED");
    assert.equal(body.params.documentId, "INV-1");
    assert.match(body.message, /INV-1/);
  });
});

describe("W2-CL-API ledger classification by code", () => {
  it("derives OPERATION_DOWN_PAYMENT from the write-time marker, never from the display language", () => {
    assert.equal(revenuePaymentKind("OPERATION_PAYMENT", "Operation down payment · Jane"), "OPERATION_DOWN_PAYMENT");
    assert.equal(revenuePaymentKind("OPERATION_PAYMENT", "دفعة مقدمة · منى"), "OPERATION_DOWN_PAYMENT"); // historical rows keep working
    assert.equal(revenuePaymentKind("OPERATION_PAYMENT", "Operation payment · Jane"), null);
    assert.equal(revenuePaymentKind("VISIT", "Operation down payment"), null);
    assert.equal(revenuePaymentKind("OPERATION_PAYMENT", null), null);
  });
});

describe("W2-CL-API integration hints and prescription header", () => {
  const fallback = { summary: "S", actions: ["a"], severity: "warning" as const };
  it("localizes to fr and es, keeps en as the source and ar unchanged", () => {
    assert.match(localizeIntegrationFailureResolution("fr-FR", "auth", fallback).summary, /authentification/);
    assert.match(localizeIntegrationFailureResolution("es", "forbidden", fallback).summary, /permiso/);
    assert.equal(localizeIntegrationFailureResolution("en", "auth", fallback), fallback);
    assert.equal(localizeIntegrationFailureResolution("ar", "auth", fallback).summary, "فشل مصادقة التكامل.");
    assert.ok(localizeIntegrationFailureResolution("fr", "default", fallback).actions.length >= 2);
  });
  it("clinic-entered header text is data: fr and es show the English entry, then Arabic", () => {
    const row = { prescriptionHeaderDescriptionEn: "Cardiology", prescriptionHeaderDescriptionAr: "قلب" };
    assert.equal(resolvePrescriptionHeaderDescription(row, "fr"), "Cardiology");
    assert.equal(resolvePrescriptionHeaderDescription(row, "ar"), "قلب");
    assert.equal(resolvePrescriptionHeaderDescription({ ...row, prescriptionHeaderDescriptionEn: "" }, "es"), "قلب");
  });
});
