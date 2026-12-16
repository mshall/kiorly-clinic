import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import { buildThermalPaymentReceiptPdf, buildThermalQueueTicketPdf } from "./thermal-templates";
import { unsupportedLatinCodePoints } from "./pdf-latin";

/**
 * W2-CL-API: French and Spanish labels in the thermal templates, and proof that Arabic and English output did not change.
 * The pinned digests were computed from the template code BEFORE this change (fixed clock), so any drift in ar/en fails here.
 */
function withFixedClock<T>(fn: () => T): T {
  const Real = Date;
  class Fixed extends Real {
    constructor(...a: unknown[]) {
      super(...((a.length ? a : ["2026-12-16T10:00:00Z"]) as [string]));
    }
  }
  (globalThis as { Date: DateConstructor }).Date = Fixed as unknown as DateConstructor;
  try {
    return fn();
  } finally {
    (globalThis as { Date: DateConstructor }).Date = Real;
  }
}
const sha = (b: Buffer): string => createHash("sha256").update(b).digest("hex");

const ticket = (locale?: "ar" | "en" | "fr" | "es", patientName = "Mona") =>
  buildThermalQueueTicketPdf({ clinicNameEn: "Demo Clinic", clinicNameAr: "عيادة تجريبية", ticketNumber: 42, patientName, locale });
const receipt = (locale?: "ar" | "en" | "fr" | "es", patientName = "Mona") =>
  buildThermalPaymentReceiptPdf({ clinicNameEn: "Demo Clinic", clinicNameAr: "عيادة تجريبية", receiptNumber: "R-1", patientName, lines: [{ label: "Visit", amount: "300.00" }], total: "300.00", currency: "EGP", method: "CASH", locale });

const PINNED: Record<string, string> = {
  "ar ticket": "91bb395e33607feb6f6179353ddbb57a15675826ff85dd63bb539d848a812d41",
  "ar receipt": "5272a448ac6c0178ab762cb24f4178f9fd072a404e14378203067a792aad30fb",
  "en ticket": "b155e91838e37718aaf7d014ecfa8109b5540c8f7027caafa0c2147ebed9ffc1",
  "en receipt": "16a468fed1858237ad99d3d4a839cc32b9d37f31e19ddee3a88a9f1280c41fa4",
};

describe("thermal templates: ar and en are byte-identical to before", () => {
  it("ar and en digests are pinned", () => {
    withFixedClock(() => {
      assert.equal(sha(ticket("ar")), PINNED["ar ticket"]);
      assert.equal(sha(receipt("ar")), PINNED["ar receipt"]);
      assert.equal(sha(ticket("en")), PINNED["en ticket"]);
      assert.equal(sha(receipt("en")), PINNED["en receipt"]);
      // no locale keeps today's default (Arabic)
      assert.equal(sha(ticket(undefined)), PINNED["ar ticket"]);
    });
  });
});

describe("thermal templates: French and Spanish", () => {
  const text = (pdf: Buffer): string => pdf.toString("latin1");
  it("draw the localized labels, distinct from Arabic and English", () => {
    withFixedClock(() => {
      assert.match(text(ticket("fr")), /Ticket de file d’attente|Ticket de file d\\222attente/);
      assert.match(text(receipt("fr")), /Re\\347u de paiement|Reçu de paiement/);
      assert.match(text(receipt("es")), /M\\351todo|Método/);
      assert.match(text(receipt("es")), /Recibo de pago/);
      assert.notEqual(sha(ticket("fr")), sha(ticket("en")));
      assert.notEqual(sha(receipt("es")), sha(receipt("en")));
    });
  });
  it("every label is drawable with the Latin font (no missing glyph) and fits a thermal line", () => {
    for (const s of ["Ticket de file d’attente", "Reçu de paiement", "Mode", "Turno de espera", "Recibo de pago", "Método"]) {
      assert.deepEqual(unsupportedLatinCodePoints(s), [], s);
      assert.ok(s.length <= 32, `${s} fits 32 characters`);
    }
  });
  it("an Arabic name inside French or Spanish output does not break the document", () => {
    withFixedClock(() => {
      for (const l of ["fr", "es"] as const) {
        assert.ok(receipt(l, "منى أحمد").length > 500);
        assert.ok(ticket(l, "منى أحمد").length > 500);
      }
    });
  });
});
