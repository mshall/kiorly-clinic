import assert from "node:assert/strict";
import { describe, it } from "node:test";
import QRCode from "qrcode";
import { actionsAllowed, assertNoStoredValue, present, redactForSharedDevice, walletEligibility, type Card } from "./cards.core";
import { canUse, foldLedger, planRefund, position, resumeExpiry, valueOfUnits } from "./entitlement.core";
import { bindRecipient, checkQr, hashQr, isAllowedRedirectTarget, isLinkPreviewAgent, looksLikeQr2, newQrSecret, QR_REGISTRY, QR_TYPES, resolveRedirect, sanitiseAnalytics, scrubQr, type QrRow } from "./qr-policy.core";
import { allocateToInstallments, buildModel, computeTotals, formatMinor, MIN_MODULE_MM, paymentState, PdfFontRequired, qrModuleMm, renderHtml, renderPdf, renderText, splitInstallments, TEXT_COLUMNS, validateRefund, wrap, type ReceiptInput } from "./receipt.core";

const base: ReceiptInput = {
  kind: "PAYMENT", receiptNumber: "RC-1", issuedAt: "2026-12-18T10:00:00Z", currency: "EGP", vertical: "LAB", brandingPermitted: true, reference: "INV-77",
  provider: { legalName: "Nile Lab LLC", legalNameAr: "معمل النيل", brandName: "Nile Lab", address: "1 Tahrir St, Cairo", phone: "+20 2 5555 0000", licenseNumber: "L-123", branchId: "b1", branchName: "Maadi" },
  patient: { displayName: "Sara Hassan Ali", mrn: "MRN-0042" },
  lines: [{ description: "HIV test", quantity: 1, unitMinor: 50000, discountMinor: 0, taxMinor: 0, sensitive: true }, { description: "CBC", quantity: 2, unitMinor: 15000, discountMinor: 5000, taxMinor: 2100 }],
  payments: [{ method: "CARD", amountMinor: 60000, at: "2026-12-18T10:00:00Z" }], refunds: [], supportPhone: "+20 100 000 0000", rebookUrl: "https://app.kiorly.com/b/maadi",
};

describe("P07 receipts", () => {
  it("totals are exact and state follows the money", () => {
    const t = computeTotals(base);
    assert.equal(t.totalMinor, 50000 + 25000 + 2100); // 77100
    assert.equal(t.paidMinor, 60000);
    assert.equal(t.balanceMinor, 17100);
    assert.equal(paymentState(t), "PARTIALLY_PAID");
    const full = computeTotals({ ...base, payments: [{ method: "CASH", amountMinor: 77100, at: "x" }], refunds: [] });
    assert.equal(paymentState(full), "PAID");
  });
  it("partial refund keeps original posted amounts and refuses more than was paid", () => {
    const withRefund = { ...base, payments: [{ method: "CASH", amountMinor: 77100, at: "x" }], refunds: [{ amountMinor: 10000, at: "y" }] };
    const t = computeTotals(withRefund);
    assert.equal(t.paidMinor, 77100); assert.equal(t.netPaidMinor, 67100); assert.equal(paymentState(t), "PARTIALLY_REFUNDED");
    assert.equal(validateRefund(computeTotals({ ...withRefund, refunds: [] }), 77101).ok, false);
    assert.equal(validateRefund(computeTotals({ ...withRefund, refunds: [] }), 77100).ok, true);
    assert.equal(validateRefund(computeTotals({ ...withRefund, refunds: [] }), 0).ok, false);
    assert.equal(paymentState(computeTotals({ ...withRefund, refunds: [{ amountMinor: 77100, at: "y" }] })), "REFUNDED");
  });
  it("instalments split exactly and allocate in order", () => {
    const plan = splitInstallments(100001, 3, "2026-12-20");
    assert.deepEqual(plan.map((p) => p.amountMinor), [33334, 33334, 33333]);
    assert.equal(plan.reduce((a, p) => a + p.amountMinor, 0), 100001);
    const a = allocateToInstallments(plan, 40000);
    assert.deepEqual(a.map((p) => p.paidMinor), [33334, 6666, 0]);
    assert.throws(() => splitInstallments(10, 0, "2026-12-20"));
  });
  it("payer view hides service names and the record number; patient view masks the record number", () => {
    const pat = buildModel(base, "PATIENT"); const pay = buildModel(base, "PAYER");
    assert.equal(pat.mrnMasked, "***042"); assert.equal(pay.mrnMasked, null);
    assert.ok(pat.displayLines.some((l) => l.description === "HIV test"));
    assert.ok(!JSON.stringify(pay.displayLines).includes("HIV"));
    const html = renderHtml(pay, "en", "A4");
    assert.ok(!html.includes("HIV") && !html.includes("MRN-0042") && !html.includes("Hassan"));
  });
  it("html carries legal details, Powered by Kiorly, RTL direction and escapes input", () => {
    const html = renderHtml(buildModel({ ...base, provider: { ...base.provider, legalName: "<b>X</b>" } }, "PATIENT"), "ar", "T80");
    assert.ok(html.includes('dir="rtl"') && html.includes("بدعم من كيورلي") && html.includes("معمل النيل"));
    const en = renderHtml(buildModel({ ...base, provider: { ...base.provider, legalName: "<b>X</b>" } }, "PATIENT"), "en", "A4");
    assert.ok(en.includes("&lt;b&gt;X&lt;/b&gt;") && en.includes("Powered by Kiorly") && en.includes("L-123"));
    assert.ok(/@page\{size:80mm auto/.test(html));
  });
  it("thermal text never exceeds the column width on 58 and 80 mm, in Arabic and English, with long unbroken words", () => {
    for (const paper of ["T58", "T80"] as const) for (const locale of ["ar", "en", "fr", "es"] as const) {
      const m = buildModel({ ...base, reference: "X".repeat(70), lines: [{ description: "فحص صورة دم كاملة مع تحليل مفصل جدا للغاية".repeat(2), quantity: 1, unitMinor: 1234, discountMinor: 0, taxMinor: 0 }] }, "PATIENT");
      const text = renderText(m, locale, paper);
      for (const line of text.split("\n")) assert.ok([...line].length <= TEXT_COLUMNS[paper], `${paper}/${locale}: ${line}`);
    }
    assert.deepEqual(wrap("a".repeat(10), 4), ["aaaa", "aaaa", "aa"]);
  });
  it("reprint is labelled, is not a payment request, and carries no claim QR", () => {
    const html = renderHtml(buildModel(base, "PATIENT", 2), "en", "A4", "<svg/>");
    assert.ok(html.includes("COPY") && html.includes("grants no access") && !html.includes("<svg/>"));
    const withClaim = renderHtml(buildModel({ ...base, claimUrl: "https://x/q#kq2_a" }, "PATIENT"), "en", "A4", "<svg/>");
    assert.ok(withClaim.includes("<svg/>"));
  });
  it("pdf is a valid Latin PDF; Arabic needs a font and says so", () => {
    const pdf = renderPdf(buildModel(base, "PATIENT"), "fr");
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-"); assert.ok(pdf.toString("latin1").trim().endsWith("%%EOF"));
    assert.throws(() => renderPdf(buildModel(base, "PATIENT"), "ar"), PdfFontRequired);
  });
  it("claim QR is scannable at thermal size and money formats per currency", async () => {
    const url = "https://clinics.test.kiorly.com/q#" + newQrSecret();
    const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
    for (const paper of ["T58", "T80", "A4"] as const) assert.ok(qrModuleMm(qr.modules.size, paper) >= MIN_MODULE_MM, `${paper} ${qrModuleMm(qr.modules.size, paper)}`);
    assert.equal(formatMinor(12345, "EGP"), "123.45"); assert.equal(formatMinor(12345, "KWD"), "123.450"); assert.equal(formatMinor(-5, "EGP"), "-0.05");
  });
});

describe("P08 QR registry", () => {
  it("declares all fourteen types with audit, and gives public types no TTL but private ones a TTL", () => {
    assert.equal(QR_TYPES.length, 14);
    for (const t of QR_TYPES) { const p = QR_REGISTRY[t]; assert.ok(p.purpose && p.audit && p.cancelBy.length); if (p.audience !== "PUBLIC") assert.ok(p.ttlSeconds && p.ttlSeconds > 0, t); else assert.equal(p.stateChanging, false, t); }
    assert.equal(QR_REGISTRY.CHECK_IN.existingHandler, "passport-portal.checkin-code");
    assert.equal(QR_REGISTRY.PATIENT_SHARING.existingHandler, "passport-consent.share-challenge");
  });
  it("redirects only through the allow list, never to a supplied host", () => {
    assert.equal(resolveRedirect(QR_REGISTRY.BRANCH, "BRANCH_PAGE", "abcdefgh12"), "/p?ref=abcdefgh12");
    assert.equal(resolveRedirect(QR_REGISTRY.BRANCH, "PAYMENT_PAGE", "abcdefgh12"), null);
    for (const bad of ["https://evil.example/p", "//evil.example", "/p\\..\\x", "/%2F%2Fevil.example", "/unknown", "javascript:alert(1)", "/p\n"]) assert.equal(isAllowedRedirectTarget(bad), false, bad);
    assert.equal(isAllowedRedirectTarget("/pay?ref=abc"), true);
  });
  const pep = "pepper";
  const row = (o: Partial<QrRow> = {}): QrRow => ({ type: "PAYMENT", status: "ACTIVE", expiresAt: new Date("2026-12-20"), uses: 0, maxUses: 3, tenantId: "t1", recipientDigest: bindRecipient("+20100", pep), clinicId: "c1", ...o });
  const ctx = { now: new Date("2026-12-19"), expectedType: "PAYMENT" as const, tenantId: "t1", recipientDigest: bindRecipient("+20100", pep), accountRef: "a" };
  it("checks: wrong type, wrong tenant, expiry, revoked, forwarded to another recipient, exhausted, wrong branch", () => {
    assert.deepEqual(checkQr(row(), ctx), { ok: true });
    assert.equal((checkQr(row({ type: "REPORT" }), ctx) as { reason: string }).reason, "WRONG_TYPE");
    assert.equal((checkQr(row({ tenantId: "t2" }), ctx) as { reason: string }).reason, "WRONG_TENANT");
    assert.equal((checkQr(row({ expiresAt: new Date("2026-12-18") }), ctx) as { reason: string }).reason, "EXPIRED");
    assert.equal((checkQr(row({ status: "REVOKED" }), ctx) as { reason: string }).reason, "NOT_ACTIVE");
    assert.equal((checkQr(row(), { ...ctx, recipientDigest: bindRecipient("+20111", pep) }) as { reason: string }).reason, "WRONG_RECIPIENT");
    assert.equal((checkQr(row({ uses: 3 }), ctx) as { reason: string }).reason, "EXHAUSTED");
    assert.equal((checkQr(row(), { ...ctx, clinicId: "c2" }) as { reason: string }).reason, "WRONG_BRANCH");
    assert.equal((checkQr(row({ type: "REPORT", maxUses: 1, recipientDigest: null }), { ...ctx, expectedType: "REPORT" }) as { reason: string }).reason, "NEEDS_STEP_UP");
  });
  it("secrets are unpredictable, keyed-hashed and scrubbed from logs and analytics", () => {
    const a = newQrSecret(), b = newQrSecret();
    assert.ok(looksLikeQr2(a) && a !== b && !looksLikeQr2("kq2_short"));
    assert.notEqual(hashQr(a, "p1"), hashQr(a, "p2"));
    assert.ok(!scrubQr(`GET /q?x=${a} ref ${a}`).includes(a));
    const e = sanitiseAnalytics({ type: "BRANCH", outcome: "OK", patientName: "Sara", mrn: "42", handle: a, referrer: `https://x/q#${a}` });
    assert.deepEqual(Object.keys(e).sort(), ["handle", "outcome", "type"]); assert.ok(!JSON.stringify(e).includes(a));
  });
  it("link preview agents and prefetchers are recognised; browsers are not", () => {
    for (const ua of ["WhatsApp/2.23", "facebookexternalhit/1.1", "Slackbot-LinkExpanding 1.0", "TelegramBot (like TwitterBot)", "Mozilla/5.0 (compatible; Googlebot/2.1)", "curl/8.0", undefined, ""]) assert.equal(isLinkPreviewAgent(ua), true, String(ua));
    assert.equal(isLinkPreviewAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1"), false);
    assert.equal(isLinkPreviewAgent("Mozilla/5.0 Chrome/120", "prefetch"), true);
  });
});

describe("P15 entitlement ledger (pure)", () => {
  const ten = { totalUnits: 10, redeemedUnits: 3, heldUnits: 2, voidedUnits: 0 };
  it("ten sessions, three redeemed, two held: five available, seven unused including holds", () => {
    const p = position(ten);
    assert.equal(p.availableUnits, 5); assert.equal(p.unusedIncludingHolds, 7);
  });
  it("ledger fold equals the counters, and a hold that was redeemed counts once", () => {
    const entries = [{ kind: "ISSUE" as const, units: 10 }, ...[1, 2, 3].map((i) => ({ kind: "REDEEM" as const, units: 1, holdId: undefined, i })), { kind: "HOLD" as const, units: 1, holdId: "h1" }, { kind: "HOLD" as const, units: 1, holdId: "h2" }, { kind: "HOLD" as const, units: 1, holdId: "h3" }, { kind: "REDEEM" as const, units: 1, holdId: "h3" }, { kind: "RELEASE" as const, units: 1, holdId: "h3" }];
    const c = foldLedger(entries.slice(0, 7).concat(entries.slice(7, 8)), 10);
    assert.deepEqual(c, { totalUnits: 10, redeemedUnits: 4, heldUnits: 2, voidedUnits: 0 });
  });
  it("gates: frozen, expired, other service, other branch, stranger, no units", () => {
    const t = { services: ["s1"], branches: ["c1"] as readonly string[] | "ALL", expiresAt: new Date("2026-12-31"), ownerPatientId: "p1", familyPatientIds: ["p2"] };
    const k = { now: new Date("2026-12-18"), serviceId: "s1", clinicId: "c1", patientId: "p1", units: 1 };
    assert.deepEqual(canUse("ACTIVE", t, ten, k), { ok: true });
    assert.equal((canUse("FROZEN", t, ten, k) as { reason: string }).reason, "FROZEN");
    assert.equal((canUse("ACTIVE", t, ten, { ...k, now: new Date("2027-01-01") }) as { reason: string }).reason, "EXPIRED");
    assert.equal((canUse("ACTIVE", t, ten, { ...k, serviceId: "s9" }) as { reason: string }).reason, "SERVICE_NOT_COVERED");
    assert.equal((canUse("ACTIVE", t, ten, { ...k, clinicId: "c9" }) as { reason: string }).reason, "BRANCH_NOT_COVERED");
    assert.equal((canUse("ACTIVE", t, ten, { ...k, patientId: "p9" }) as { reason: string }).reason, "NOT_ELIGIBLE_PERSON");
    assert.equal(canUse("ACTIVE", t, ten, { ...k, patientId: "p2" }).ok, true);
    assert.equal((canUse("ACTIVE", t, { ...ten, redeemedUnits: 8 }, k) as { reason: string }).reason, "NO_UNITS_AVAILABLE");
  });
  it("unit value is exact across the whole package", () => {
    assert.equal(valueOfUnits(10000, 10, 10), 10000); assert.equal(valueOfUnits(10001, 3, 3), 10001); assert.equal(valueOfUnits(10000, 10, 3), 3000);
  });
  it("refund returns only unused un-held value and never reopens redeemed units", () => {
    const e = { priceMinor: 10000, paidMinor: 10000, refundedMinor: 0, ...ten };
    const over = planRefund(e, 7000); // 3000 redeemed is gone, 2000 held, 5000 free
    assert.equal(over.ok, false); assert.equal((over as { reason: string }).reason, "HELD_UNITS_BLOCK");
    assert.equal((over as { maxRefundableMinor: number }).maxRefundableMinor, 5000); assert.equal((over as { maxWithHoldsReleasedMinor: number }).maxWithHoldsReleasedMinor, 7000);
    assert.equal((planRefund(e, 7001) as { reason: string }).reason, "EXCEEDS_UNUSED_VALUE");
    const ok = planRefund(e, 5000);
    assert.ok(ok.ok); assert.equal((ok as { unitsToVoid: number }).unitsToVoid, 5);
    const after = { ...e, refundedMinor: 5000, voidedUnits: 5 };
    assert.equal((planRefund(after, 1) as { reason: string }).reason, "HELD_UNITS_BLOCK");
    assert.equal(position(after).availableUnits, 0); assert.equal(after.redeemedUnits, 3);
  });
  it("freeze extends the expiry by the frozen time", () => {
    assert.equal(resumeExpiry(new Date("2026-12-31T00:00:00Z"), new Date("2026-12-10T00:00:00Z"), new Date("2026-12-13T00:00:00Z"))!.toISOString(), "2027-01-03T00:00:00.000Z");
    assert.equal(resumeExpiry(null, new Date(), new Date()), null);
  });
});

describe("P14 cards", () => {
  const card: Card = { id: "c", kind: "PACKAGE", issuer: "Nile Clinic", subjectRef: "p1", subjectLabel: "Sara Hassan Ali", status: "ACTIVE", expiresAt: "2026-12-30T00:00:00Z", refreshedAt: "2026-12-18T09:00:00Z", title: "Package", details: { unitsAvailable: 5, unitsTotal: 10, number: "RC-1", phone: "+20100" } };
  it("expiry wins over stored ACTIVE, stale copies offer no action", () => {
    const now = new Date("2026-12-18T09:10:00Z");
    assert.equal(present(card, now).status, "ACTIVE"); assert.equal(actionsAllowed(present(card, now)), true);
    assert.equal(present(card, new Date("2026-12-31")).status, "EXPIRED");
    const stale = present(card, new Date("2026-12-18T10:00:00Z")); assert.equal(stale.stale, true); assert.equal(actionsAllowed(stale), false);
  });
  it("shared device keeps title, status and units only; names become initials", () => {
    const r = redactForSharedDevice(card);
    assert.equal(r.subjectLabel, "S.H.A"); assert.deepEqual(r.details, { unitsAvailable: 5, unitsTotal: 10 }); assert.equal(r.redacted, true);
  });
  it("stored value is refused; wallet eligibility is never granted in this phase", () => {
    assert.throws(() => assertNoStoredValue({ balance: 5 }), /STORED_VALUE/);
    assert.throws(() => present({ ...card, details: { walletBalance: 5 } }, new Date()));
    assert.equal(walletEligibility(card).eligible, false); assert.equal(walletEligibility({ ...card, kind: "RECEIPT" }).reason, "SENSITIVE_KIND_NEVER_ON_LOCK_SCREEN");
  });
});
