/**
 * FC-WC S03 digital forms for every clinic (contracts 1.62.0 clinic.digital_forms), real Postgres:
 * a draft is never filled in; consent wording needs the legal review reference; a change to an approved form is a new draft version and the old version
 * stays approved until the new one is; the patient signs against the digest of what they saw (409 FORM_CHANGED); answers are checked; a signed submission
 * lists the answers that changed since the previous one; the home link is one-use (also in parallel), expires and shows no patient data; flag OFF refused.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { PlanKey } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { buildKit, buildWorld, cleanup, snapshotFor, type World } from "../home-visits/hv-test-kit";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { validateEvent } from "@kiorly/contracts";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { WcFormsService } from "./wc-forms.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const code = async (x: Promise<unknown>) => {
  try {
    await x;
    return "OK";
  } catch (e) {
    const r = (e as { getResponse?: () => { code?: string } | string }).getResponse?.();
    return (typeof r === "object" && r?.code) || (e as { status?: number }).status || String(e);
  }
};
const FIELDS = [
  { id: "allergies", kind: "YES_NO", labelEn: "Any allergies?", labelAr: "هل لديك حساسية؟", required: true },
  { id: "allergy_details", kind: "TEXT", labelEn: "Which?", labelAr: "ما هي؟" },
  { id: "smoker", kind: "CHOICE", labelEn: "Smoking", labelAr: "التدخين", required: true, options: [{ value: "never", labelEn: "Never", labelAr: "أبدًا" }, { value: "current", labelEn: "Current", labelAr: "حاليًا" }] },
];
const SIG = { signedBy: "PATIENT" as const, signerName: "Test Patient", method: "TYPED" as const, signature: "Test Patient", locale: "en" as const };

describe("S03 digital forms for every clinic: approval, versions, signed submissions, changed answers, one-use home link", () => {
  let g: World, other: World;
  let svc: WcFormsService, off: WcFormsService;
  before(async () => {
    await prisma.$connect();
    g = await buildWorld(prisma, `${suffix}fg`, { plan: PlanKey.ENTERPRISE });
    other = await buildWorld(prisma, `${suffix}fo`, { plan: PlanKey.ENTERPRISE });
    svc = new WcFormsService(p, new AuditService(p), (await buildKit(prisma)).flags);
    off = new WcFormsService(p, new AuditService(p), (await buildKit(prisma, snapshotFor({ off: ["clinic.digital_forms"] }))).flags);
  });
  after(async () => {
    for (const w of [g, other]) await cleanup(prisma, w.tenantId);
    await prisma.$disconnect();
  });

  it("templates: managers only, questions checked, flag OFF refused; consent needs wording and the legal review reference; a draft cannot be filled in", async () => {
    const base = { kind: "MEDICAL_HISTORY", titleEn: "Medical history", titleAr: "التاريخ الطبي", fields: FIELDS };
    assert.equal(await code(off.saveTemplate(g.tenantId, g.admin.jwt, base)), "FEATURE_DISABLED");
    assert.equal(await code(svc.saveTemplate(g.tenantId, g.clinician.jwt, base)), "MANAGER_REQUIRED");
    assert.equal(await code(svc.saveTemplate(g.tenantId, g.admin.jwt, { ...base, fields: [{ id: "x", kind: "CHOICE", labelEn: "a", labelAr: "ب", options: [] }] })), "INVALID_INPUT", "KVF checkTemplate (HTTP 400)");
    assert.equal(await code(svc.saveTemplate(g.tenantId, g.admin.jwt, { ...base, kind: "CONSENT", fields: FIELDS.slice(0, 1) })), "CONSENT_WORDING_REQUIRED");
    const consent = await svc.saveTemplate(g.tenantId, g.admin.jwt, { ...base, kind: "CONSENT", titleEn: "Consent", titleAr: "موافقة", bodyEn: "I agree to the examination.", bodyAr: "أوافق على الفحص.", fields: FIELDS.slice(0, 1) });
    assert.equal(await code(svc.submitAtClinic(g.tenantId, g.admin.jwt, { patientId: g.patient.id, templateId: consent.id, digest: consent.digest, answers: { allergies: false }, signature: SIG, idempotencyKey: `c0-${suffix}` })), "FORM_NOT_APPROVED");
    assert.equal(await code(svc.approveTemplate(g.tenantId, g.admin.jwt, consent.id, {})), "LEGAL_REVIEW_REQUIRED");
    const ok = await svc.approveTemplate(g.tenantId, g.admin.jwt, consent.id, { legalReviewRef: "Counsel memo 2026-12-04" });
    assert.equal(ok.status, "APPROVED");
    assert.equal(await code(svc.approveTemplate(other.tenantId, other.admin.jwt, consent.id, { legalReviewRef: "x" })), 404, "another organisation's form is unknown");
  });

  it("submissions: digest of what the patient saw, answers checked, changed answers listed, idempotent; a new version keeps the old one until approved", async () => {
    const t1 = await svc.saveTemplate(g.tenantId, g.admin.jwt, { kind: "MEDICAL_HISTORY", titleEn: "History", titleAr: "التاريخ", fields: FIELDS });
    await svc.approveTemplate(g.tenantId, g.admin.jwt, t1.id, {});
    const submit = (answers: unknown, key: string, digest = t1.digest, templateId = t1.id) => svc.submitAtClinic(g.tenantId, g.admin.jwt, { patientId: g.patient.id, templateId, digest, answers, signature: SIG, idempotencyKey: key });
    assert.equal(await code(submit({ allergies: true }, `s0-${suffix}`)), "ANSWER_REQUIRED");
    assert.equal(await code(submit({ allergies: true, smoker: "sometimes" }, `s0-${suffix}`)), "INVALID_ANSWERS");
    assert.equal(await code(submit({ allergies: true, smoker: "never", hacked: "x" }, `s0-${suffix}`)), "INVALID_ANSWERS");
    assert.equal(await code(submit({ allergies: true, smoker: "never" }, `s0-${suffix}`, "stale-digest")), "FORM_CHANGED");
    const [a, b] = await Promise.all([submit({ allergies: true, allergy_details: "Penicillin", smoker: "never" }, `s1-${suffix}`), submit({ allergies: true, allergy_details: "Penicillin", smoker: "never" }, `s1-${suffix}`)]);
    assert.equal(a.id, b.id, "one submission for a replayed key");
    assert.deepEqual(a.changedFieldIds, []);
    const second = await submit({ allergies: true, allergy_details: "Penicillin, latex", smoker: "current" }, `s2-${suffix}`);
    assert.deepEqual(second.changedFieldIds, ["allergy_details", "smoker"]);
    const row = await prisma.clinicFormSubmission.findUniqueOrThrow({ where: { id: second.id } });
    assert.equal(row.signatureDigest, createHash("sha256").update("Test Patient", "utf8").digest("hex"));

    const v2 = await svc.saveTemplate(g.tenantId, g.admin.jwt, { familyRef: t1.familyRef, kind: "MEDICAL_HISTORY", titleEn: "History v2", titleAr: "التاريخ 2", fields: FIELDS });
    assert.equal(v2.version, 2);
    assert.equal(v2.status, "DRAFT");
    assert.equal((await prisma.clinicFormTemplate.findUniqueOrThrow({ where: { id: t1.id } })).status, "APPROVED", "v1 stays in use until v2 is approved");
    await svc.approveTemplate(g.tenantId, g.admin.jwt, v2.id, {});
    assert.equal((await prisma.clinicFormTemplate.findUniqueOrThrow({ where: { id: t1.id } })).status, "RETIRED");
    assert.equal(await code(submit({ allergies: false, smoker: "never" }, `s3-${suffix}`)), "FORM_NOT_APPROVED", "the retired version cannot be filled in");
    const list = await svc.patientSubmissions(g.tenantId, g.patient.id);
    assert.equal(list.items.length, 2);
  });

  it("home link: one use (also in parallel), no patient data on the page, refused when used or expired", async () => {
    const t = await svc.saveTemplate(g.tenantId, g.admin.jwt, { kind: "INTAKE", titleEn: "Intake", titleAr: "الاستقبال", fields: FIELDS.slice(0, 1) });
    assert.equal(await code(svc.createLink(g.tenantId, g.admin.jwt, { patientId: g.patient.id, templateId: t.id })), "FORM_NOT_APPROVED");
    await svc.approveTemplate(g.tenantId, g.admin.jwt, t.id, {});
    assert.equal(await code(svc.createLink(g.tenantId, g.admin.jwt, { patientId: other.patient.id, templateId: t.id })), 404);
    const l = await svc.createLink(g.tenantId, g.admin.jwt, { patientId: g.patient.id, templateId: t.id });
    const raw = l.path.split("/").pop()!;
    const page = await svc.publicForm(raw);
    assert.doesNotMatch(JSON.stringify(page), /Test Patient|MRN|\+20|patientId/);
    const body = { digest: page.form.digest, answers: { allergies: false }, signature: { ...SIG, locale: "ar" as const } };
    const par = await Promise.all([svc.publicSubmit(raw, body), svc.publicSubmit(raw, body)].map(code));
    assert.deepEqual(par.sort(), ["LINK_USED", "OK"]);
    assert.equal(await prisma.clinicFormSubmission.count({ where: { tenantId: g.tenantId, templateId: t.id } }), 1);
    assert.equal(await code(svc.publicForm(raw)), "LINK_USED");
    const l2 = await svc.createLink(g.tenantId, g.admin.jwt, { patientId: g.patient.id, templateId: t.id });
    await prisma.clinicFormLink.update({ where: { id: l2.linkId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    assert.equal(await code(svc.publicForm(l2.path.split("/").pop()!)), "LINK_EXPIRED");
    assert.equal(await code(svc.publicForm("not-a-real-token-at-all-xyz")), 404);
  });

  it("KVF rules: a minor's consent is signed by a guardian; a Nurse organisation's submission emits FormSubmitted (KVF payload, valid against the contract, no answers)", async () => {
    const consent = await svc.saveTemplate(g.tenantId, g.admin.jwt, { kind: "CONSENT", titleEn: "Consent minor", titleAr: "موافقة قاصر", bodyEn: "I agree.", bodyAr: "أوافق.", fields: FIELDS.slice(0, 1) });
    await svc.approveTemplate(g.tenantId, g.admin.jwt, consent.id, { legalReviewRef: "Counsel memo" });
    const minor = await prisma.patient.update({ where: { id: g.patient.id }, data: { dob: new Date(Date.now() - 10 * 365 * 86_400_000) } }); // a ten-year-old
    const sign = (by: "PATIENT" | "GUARDIAN", key: string) => svc.submitAtClinic(g.tenantId, g.admin.jwt, { patientId: minor.id, templateId: consent.id, digest: consent.digest, answers: { allergies: false }, signature: { ...SIG, signedBy: by, signerName: "Parent Name" }, idempotencyKey: key });
    assert.equal(await code(sign("PATIENT", `m1-${suffix}`)), "GUARDIAN_REQUIRED");
    assert.equal((await sign("GUARDIAN", `m2-${suffix}`)).replayed, false);

    const n = await buildWorld(prisma, `${suffix}fn`, { edition: "NURSE", kind: "AGENCY", plan: PlanKey.NURSE_AGENCY });
    try {
      const nsvc = new WcFormsService(p, new AuditService(p), (await buildKit(prisma)).flags, new OutboxEventService(p));
      const t = await nsvc.saveTemplate(n.tenantId, n.admin.jwt, { kind: "INTAKE", titleEn: "Nurse intake", titleAr: "استقبال التمريض", fields: FIELDS });
      await nsvc.approveTemplate(n.tenantId, n.admin.jwt, t.id, {});
      const r = await nsvc.submitAtClinic(n.tenantId, n.admin.jwt, { patientId: n.patient.id, templateId: t.id, digest: t.digest, answers: { allergies: true, allergy_details: "Latex", smoker: "never" }, signature: SIG, idempotencyKey: `n1-${suffix}` });
      const ev = await prisma.outboxEvent.findFirstOrThrow({ where: { tenantId: n.tenantId, type: "FormSubmitted", aggregateId: r.id } });
      const v = validateEvent("FormSubmitted", { eventId: ev.id, type: ev.type, aggregateType: ev.aggregateType, aggregateId: ev.aggregateId, target: ev.target, occurredAt: ev.createdAt.toISOString(), data: ev.payload });
      assert.ok(v.valid, v.valid ? "" : v.errors.join("; "));
      assert.equal((ev.payload as { product: string }).product, "NURSE");
      assert.equal((ev.payload as { channel: string }).channel, "KIOSK");
      assert.doesNotMatch(JSON.stringify(ev.payload), /Latex|never|allergies/);
    } finally {
      await cleanup(prisma, n.tenantId);
    }
  });

  it("KVF 1.10: the wording is inside the signed digest; wording comes in both languages or not at all; a non-consent form is signed without legal review", async () => {
    const base = { kind: "QUESTIONNAIRE", titleEn: "Worded", titleAr: "بنص", fields: FIELDS.slice(0, 1) };
    assert.equal(await code(svc.saveTemplate(g.tenantId, g.admin.jwt, { ...base, bodyEn: "Only English" })), "WORDING_BOTH_LANGUAGES");
    const a = await svc.saveTemplate(g.tenantId, g.admin.jwt, { ...base, bodyEn: "Please answer honestly.", bodyAr: "يرجى الإجابة بصدق." });
    const b = await svc.saveTemplate(g.tenantId, g.admin.jwt, { ...base, familyRef: a.familyRef, bodyEn: "Please answer honestly and fully.", bodyAr: "يرجى الإجابة بصدق." });
    assert.equal(b.version, a.version, "an unpublished draft is edited in place");
    assert.notEqual(b.digest, a.digest, "changing only the wording changes the digest the patient signs");
    const ok = await svc.approveTemplate(g.tenantId, g.admin.jwt, b.id, {});
    assert.equal(ok.status, "APPROVED", "no legal review needed for a non-consent form");
    assert.equal(await code(svc.submitAtClinic(g.tenantId, g.admin.jwt, { patientId: other.patient.id, templateId: b.id, digest: a.digest, answers: { allergies: false }, signature: SIG, idempotencyKey: `w0-${suffix}` })), 404);
    assert.equal(await code(svc.submitAtClinic(g.tenantId, g.admin.jwt, { patientId: g.patient.id, templateId: b.id, digest: a.digest, answers: { allergies: false }, signature: { ...SIG, signedBy: "GUARDIAN" }, idempotencyKey: `w1-${suffix}` })), "FORM_CHANGED", "the old wording's digest is refused");
  });
});
