/** CM10 ledger documents: VAT carved out of inclusive prices, credit notes negative, payments outside VAT per method, MRN as customer, never a name. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ledgerExport } from "@kiorly/engines";
import { ledgerDocs, OUTSIDE_VAT } from "./accountant-export";

const org = { orgRef: "t1", branchRef: "c1" };
const inv = { invoiceNumber: "INV-2027-0001", issueDate: new Date("2027-01-10T09:00:00Z"), currency: "EGP", vatPercentSnapshot: 14, patientId: "p1", patientMrn: "MRN-7", clinicTaxRegistrationNumber: "TRN-9",
  lines: [{ purpose: "Consultation", amountPaid: 114, quantity: 1, unitPrice: 114, discountPercent: 0, taxPercent: 14, itemCode: "CONS" }, { purpose: "Dressing", amountPaid: 57, quantity: 1, unitPrice: null, discountPercent: 0, taxPercent: 0, itemCode: null }] };

describe("CM10 accountant export documents", () => {
  it("invoice lines at the invoice VAT rate (inclusive), credit note negative, receipts per method outside VAT; totals reconcile", () => {
    const { docs, vat } = ledgerDocs(org, [inv], [{ id: "cn_abcdefgh123", createdAt: new Date("2027-01-12T00:00:00Z"), amount: 57, currency: "EGP", patientId: "p1", invoiceNumber: "INV-2027-0001", vatPercent: 14, reason: "x" }],
      [{ id: "pay_000000000001", createdAt: new Date("2027-01-10T09:05:00Z"), currency: "EGP", patientId: "p1", invoiceNumber: "INV-2027-0001", allocations: [{ method: "CASH", amount: 100 }, { method: "CARD", amount: 50 }, { method: "CASH", amount: 21 }] }]);
    assert.deepEqual(vat.categories.map((c) => [c.code, c.rateBps]), [["VAT_1400", 1400], [OUTSIDE_VAT, 0]]);
    const r = ledgerExport.buildExport(docs, { ...org, month: "2027-01" }, vat);
    assert.deepEqual(r.problems, []);
    const consult = r.rows.find((x) => x.description === "Consultation")!;
    assert.deepEqual([consult.net_amount, consult.vat_amount, consult.gross_amount, consult.customer_ref, consult.org_tax_no, consult.item_code], ["100.00", "14.00", "114.00", "MRN-7", "TRN-9", "CONS"]);
    const credit = r.rows.find((x) => x.doc_type === "CREDIT_NOTE")!;
    assert.equal(credit.gross_amount, "-57.00");
    assert.equal(credit.related_doc_no, "INV-2027-0001");
    const receipts = r.rows.filter((x) => x.doc_type === "RECEIPT");
    assert.deepEqual(receipts.map((x) => [x.payment_method, x.gross_amount, x.vat_amount]).sort(), [["CARD", "50.00", "0.00"], ["CASH", "121.00", "0.00"]]);
    assert.ok(!r.csv.includes("Test Patient"), "no patient names");
  });
  it("an invoice at 0% VAT gets its own category, never mixed with the payment category", () => {
    const { vat } = ledgerDocs(org, [{ ...inv, vatPercentSnapshot: 0 }], [], []);
    assert.deepEqual(vat.categories.map((c) => c.code), ["VAT_0", OUTSIDE_VAT]);
  });
});
