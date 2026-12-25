import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PickRequest, WebHost } from "@kiorly/document-capture/web";
import { importDocumentFiles, type ImportFilesResult } from "./import-files";
import { importModeForSlot, legacyAcceptForSlot, runSlotPick, type ClinicDocumentSlot } from "./slot-pick";

/** Synthetic files only. */
const bytes = (n: number, seed: number) => Uint8Array.from({ length: n }, (_, i) => (i * 11 + seed) & 255);
const mk = (name: string, type: string, n: number, seed: number) => new File([bytes(n, seed) as BlobPart], name, { type, lastModified: 1_700_000_000_000 });
const read = async (f: File) => [...new Uint8Array(await f.arrayBuffer())];

function fakeHost(files: File[] | null) {
  const picks: PickRequest[] = [];
  const host: WebHost = {
    cameraCapture: false,
    pickFiles: async (req) => { picks.push(req); return files; },
    createObjectUrl: () => "blob:fake",
    revokeObjectUrl: () => undefined,
    makeFile: (b, mime) => new File([b as BlobPart], "x", { type: mime }),
  };
  return { host, picks };
}

describe("importModeForSlot (DC-10 slice 3 mode map)", () => {
  it("paper slots use their paper mode", () => {
    const expected: Record<string, string> = {
      ENCOUNTER_LAB: "DOCUMENT_SCAN",
      ENCOUNTER_PRESCRIPTION: "PRESCRIPTION_SCAN",
      PRESCRIPTION_DRAFT: "PRESCRIPTION_SCAN",
      INSURANCE_CARD: "INSURANCE_DOCUMENT",
      NATIONAL_ID: "ID_DOCUMENT",
      EMPLOYEE_ID: "ID_DOCUMENT",
      EXPENSE_PROOF: "FINANCIAL_DOCUMENT",
      PAYMENT_RECEIPT: "FINANCIAL_DOCUMENT",
      PAYMENT_PROOF: "FINANCIAL_DOCUMENT",
      ORDER_RESULT_LAB: "DOCUMENT_SCAN",
    };
    for (const [slot, mode] of Object.entries(expected)) assert.equal(importModeForSlot(slot as ClinicDocumentSlot), mode, slot);
  });
  it("radiology and any unknown slot are never transformable (ambiguous = original)", () => {
    for (const s of ["ENCOUNTER_RADIOLOGY", "ORDER_RESULT_IMAGING", "", null, undefined, "SOMETHING_NEW", "toString", "__proto__", "constructor"]) {
      assert.equal(importModeForSlot(s as never), "GENERIC_FILE_IMPORT", String(s));
    }
  });
  it("legacy accept lists equal the lists of the controls that were replaced (kill switch path)", () => {
    assert.equal(legacyAcceptForSlot("INSURANCE_CARD"), "image/jpeg,image/png,image/webp");
    assert.equal(legacyAcceptForSlot("NATIONAL_ID"), "application/pdf,image/*");
    assert.equal(legacyAcceptForSlot("EMPLOYEE_ID"), "application/pdf,image/*");
    assert.equal(legacyAcceptForSlot("EXPENSE_PROOF"), ".pdf,application/pdf,image/jpeg,image/png,image/gif,image/webp");
    assert.equal(legacyAcceptForSlot("PAYMENT_RECEIPT"), "image/jpeg,image/png,image/webp,application/pdf");
    assert.equal(legacyAcceptForSlot("PAYMENT_PROOF"), "application/pdf,image/*");
    for (const s of ["ORDER_RESULT_LAB", "ORDER_RESULT_IMAGING"] as const) assert.equal(legacyAcceptForSlot(s), "application/pdf", s);
    for (const s of ["ENCOUNTER_LAB", "ENCOUNTER_RADIOLOGY", "ENCOUNTER_PRESCRIPTION", "PRESCRIPTION_DRAFT"] as const) assert.equal(legacyAcceptForSlot(s), "application/pdf,image/*,text/plain", s);
  });
});

describe("runSlotPick", () => {
  const ok = (files: File[]): ImportFilesResult => ({ ok: true, files });
  it("passes the slot mode, multiplicity, locale and legacy accept to the picker and returns the files", async () => {
    const seen: unknown[] = [];
    const f = mk("a.pdf", "application/pdf", 10, 1);
    const r = await runSlotPick({ slot: "INSURANCE_CARD", multiple: false, locale: "ar", pick: async (req) => { seen.push(req); return ok([f]); }, errorText: () => "x" });
    assert.deepEqual(r, { status: "files", files: [f] });
    assert.deepEqual(seen, [{ mode: "INSURANCE_DOCUMENT", multiple: false, locale: "ar", legacyAccept: "image/jpeg,image/png,image/webp" }]);
  });
  it("a cancelled chooser is silent", async () => {
    const r = await runSlotPick({ slot: "NATIONAL_ID", multiple: false, locale: "en", pick: async () => ({ ok: false, cancelled: true, code: null }), errorText: () => "boom" });
    assert.deepEqual(r, { status: "cancelled" });
  });
  it("an SDK failure returns the translated message of its code", async () => {
    const r = await runSlotPick({ slot: "EXPENSE_PROOF", multiple: false, locale: "fr", pick: async () => ({ ok: false, cancelled: false, code: "MIME_NOT_ALLOWED" }), errorText: (l, c) => `${l}:${c}` });
    assert.deepEqual(r, { status: "error", message: "fr:MIME_NOT_ALLOWED" });
  });
  it("a file over the size limit is rejected as a whole (nothing is returned)", async () => {
    const big = mk("big.pdf", "application/pdf", 101, 2);
    const small = mk("small.pdf", "application/pdf", 10, 3);
    const r = await runSlotPick({ slot: "EXPENSE_PROOF", multiple: false, locale: "en", maxBytes: 100, pick: async () => ok([small, big]), errorText: () => "x" });
    assert.deepEqual(r, { status: "tooLarge" });
    const exact = await runSlotPick({ slot: "EXPENSE_PROOF", multiple: false, locale: "en", maxBytes: 101, pick: async () => ok([big]), errorText: () => "x" });
    assert.equal(exact.status, "files");
  });
  it("a picker that throws is an INTERNAL error message, never an exception", async () => {
    const r = await runSlotPick({ slot: "EMPLOYEE_ID", multiple: false, locale: "en", pick: async () => { throw new Error("secret name.pdf"); }, errorText: (_l, c) => `msg:${c}` });
    assert.deepEqual(r, { status: "error", message: "msg:INTERNAL" });
  });
});

describe("slots through the SDK web adapter", () => {
  it("radiology slot: pdf, text, gif and image are byte identical, names and types kept, enhance never runs", async () => {
    const picked = [mk("CT.pdf", "application/pdf", 600, 4), mk("note.txt", "text/plain", 30, 5), mk("anim.gif", "image/gif", 44, 6), mk("film.jpg", "image/jpeg", 300, 7)];
    const { host } = fakeHost(picked);
    let enhanced = 0;
    const r = await importDocumentFiles({ mode: importModeForSlot("ENCOUNTER_RADIOLOGY"), multiple: true, locale: "en", sdkEnabled: true }, { host, enhance: async (f) => { enhanced++; return f; } });
    assert.ok(r.ok); if (!r.ok) return;
    assert.equal(enhanced, 0);
    for (let i = 0; i < picked.length; i++) {
      assert.equal(r.files[i].name, picked[i].name);
      assert.equal(r.files[i].type, picked[i].type);
      assert.deepEqual(await read(r.files[i]), await read(picked[i]), picked[i].name);
    }
  });
  it("paper slots keep names and run the Clinic post step once per file; a pdf is still a pdf", async () => {
    for (const slot of ["INSURANCE_CARD", "NATIONAL_ID", "EXPENSE_PROOF", "PAYMENT_RECEIPT", "ENCOUNTER_LAB"] as const) {
      const picked = [mk("doc one.pdf", "application/pdf", 120, 8)];
      const { host } = fakeHost(picked);
      const seen: string[] = [];
      const r = await importDocumentFiles({ mode: importModeForSlot(slot), multiple: false, locale: "en", sdkEnabled: true }, { host, enhance: async (f) => { seen.push(f.name); return f; } });
      assert.ok(r.ok, slot); if (!r.ok) return;
      assert.deepEqual(seen, ["doc one.pdf"], slot);
      assert.equal(r.files[0].type, "application/pdf", slot);
      assert.deepEqual(await read(r.files[0]), await read(picked[0]), slot);
    }
  });
  it("kill switch off: the previous accept list reaches the chooser and files come back as picked", async () => {
    const f = mk("proof.png", "image/png", 50, 9);
    const { host, picks } = fakeHost([f]);
    const r = await importDocumentFiles({ mode: importModeForSlot("EXPENSE_PROOF"), multiple: false, locale: "en", sdkEnabled: false, legacyAccept: legacyAcceptForSlot("EXPENSE_PROOF") }, { host, enhance: async () => { throw new Error("must not run"); } });
    assert.deepEqual(r, { ok: true, files: [f] });
    assert.equal(picks[0].accept, ".pdf,application/pdf,image/jpeg,image/png,image/gif,image/webp");
  });
});

describe("migrated screens use the shared picker (CW-05, CW-07, CW-09, CW-10, CW-13a/b/c, CW-14, CW-15)", () => {
  const src = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
  const screens: Array<[string, string, string]> = [
    ["../../components/medications-prescription-draft-panel.tsx", "PRESCRIPTION_DRAFT", "CW-05"],
    ["../../features/encounters/encounter-detail-page.tsx", "ENCOUNTER_", "CW-07"],
    ["../../features/patients/identity/insurance-card-field.tsx", "INSURANCE_CARD", "CW-09"],
    ["../../features/patients/patient-register-wizard.tsx", "NATIONAL_ID", "CW-10"],
    ["../../features/hr/hr-page.tsx", "EMPLOYEE_ID", "CW-13a"],
    ["../../features/hr/employee-detail-page.tsx", "EMPLOYEE_ID", "CW-13b"],
    ["../../features/admin/admin-create-employee-panel.tsx", "EMPLOYEE_ID", "CW-13c"],
    ["../../features/expenses/expenses-page.tsx", "EXPENSE_PROOF", "CW-14"],
    ["../../features/front-desk/collect-visit-balance-card.tsx", "PAYMENT_RECEIPT", "CW-15"],
    ["../../features/clinical/encounter-orders-panel.tsx", "ORDER_RESULT_", "CW-08"],
    ["../../features/admin/admin-kiorly-pay-dialog.tsx", "PAYMENT_PROOF", "CW-16"],
    ["../../features/operations/operations-page.tsx", "ENCOUNTER_PRESCRIPTION", "CW-17"],
  ];
  for (const [file, slot, row] of screens) {
    it(`${row}: no raw file input, slot ${slot} through the SDK picker`, () => {
      const s = src(file);
      assert.doesNotMatch(s, /type=["']file["']/, file);
      assert.match(s, /use-document-picker|DocumentPickButton/, file);
      assert.ok(s.includes(slot), `${file} names ${slot}`);
      if (row === "CW-14") assert.equal((s.match(/slot="EXPENSE_PROOF"/g) ?? []).length, 2, "create form and edit dialog");
      else if (slot.startsWith("ENCOUNTER_") === false && slot.startsWith("ORDER_") === false && row !== "CW-05") assert.equal((s.match(new RegExp(`slot="${slot}"`, "g")) ?? []).length, 1, `${file} slot prop`);
    });
  }
  it("CW-08: imaging orders import with no transformation, lab orders as a scanned document, chosen by order kind", () => {
    const s = src("../../features/clinical/encounter-orders-panel.tsx");
    assert.match(s, /o\.kind === "IMAGING" \? "ORDER_RESULT_IMAGING" : "ORDER_RESULT_LAB"/);
  });
  it("CW-17: the prescription replace goes through the picker with the clicked document id", () => {
    const s = src("../../features/operations/operations-page.tsx");
    assert.match(s, /onReplaceExisting=\{\(docId\) => \{\s*void pickDocuments\("ENCOUNTER_PRESCRIPTION"\)[\s\S]*?replaceDocumentId: docId/);
  });
  it("encounter lab and radiology and prescription slots, and replace, all go through the picker", () => {
    const s = src("../../features/encounters/encounter-detail-page.tsx");
    for (const slot of ["ENCOUNTER_LAB", "ENCOUNTER_RADIOLOGY", "ENCOUNTER_PRESCRIPTION"]) assert.ok(s.includes(slot), slot);
    assert.match(s, /startReplace[\s\S]*?pickDocuments\(/);
  });
});

describe("the new picker files", () => {
  const src = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
  it("A-09: no console output, RTL-safe classes, a real button with a translated accessible name", () => {
    for (const f of ["./slot-pick.ts", "../../components/document-pick-button.tsx", "../../components/use-document-picker.ts"]) {
      const s = src(f);
      assert.doesNotMatch(s, /console\./, f);
      assert.doesNotMatch(s, /\b(ml|mr|pl|pr)-\d|\bleft-\d|\bright-\d/, f);
    }
    const b = src("../../components/document-pick-button.tsx");
    assert.match(b, /<Button[^>]*type="button"/);
    assert.match(b, /aria-label=/);
    assert.match(b, /documentPicker\./);
  });
  it("four languages carry the picker keys", () => {
    for (const l of ["ar", "en", "fr", "es"]) {
      const d = JSON.parse(src(`../../locales/${l}.json`));
      for (const k of ["chooseFile", "chooseFiles", "chooseFor", "tooLarge"]) assert.equal(typeof d.documentPicker?.[k], "string", `${l}.${k}`);
      assert.match(d.documentPicker.tooLarge, /\{\{mb\}\}/, l);
      assert.match(d.documentPicker.chooseFor, /\{\{label\}\}.*\{\{doc\}\}|\{\{doc\}\}.*\{\{label\}\}/, l);
    }
  });
});
