import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WebHost, PickRequest } from "@kiorly/document-capture/web";
import { importDocumentFiles, importModeForDocumentCategory, LEGACY_PICKER_ACCEPT } from "./import-files";

/** Synthetic files only. */
const bytes = (n: number, seed: number) => Uint8Array.from({ length: n }, (_, i) => (i * 7 + seed) & 255);
const mk = (name: string, type: string, n: number, seed: number) => new File([bytes(n, seed) as BlobPart], name, { type, lastModified: 1_700_000_000_000 });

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
const read = async (f: File) => [...new Uint8Array(await f.arrayBuffer())];
const base = { locale: "en" as const, multiple: true, sdkEnabled: true };

describe("importModeForDocumentCategory (DC-10 slice 2)", () => {
  it("paper sections use their paper mode", () => {
    assert.equal(importModeForDocumentCategory("LAB_RESULTS"), "DOCUMENT_SCAN");
    assert.equal(importModeForDocumentCategory("PRESCRIPTION"), "PRESCRIPTION_SCAN");
    assert.equal(importModeForDocumentCategory("CONSENT"), "CONSENT_DOCUMENT");
    assert.equal(importModeForDocumentCategory("OPERATION_REPORT"), "DOCUMENT_SCAN");
  });
  it("radiology, Other, empty and unknown are never transformable (ambiguous = clinical original)", () => {
    for (const c of ["RADIOLOGY", "OTHER", "", null, undefined, "SOMETHING_NEW", "toString", "__proto__"]) assert.equal(importModeForDocumentCategory(c), "GENERIC_FILE_IMPORT", String(c));
  });
});

describe("importDocumentFiles through the SDK web adapter", () => {
  it("clinical sections: byte identical, original names and types kept, enhance never runs (pdf, text, gif included)", async () => {
    const picked = [mk("CT chest.pdf", "application/pdf", 900, 1), mk("note.txt", "text/plain", 40, 2), mk("anim.gif", "image/gif", 77, 3), mk("film.jpg", "image/jpeg", 500, 4)];
    const { host } = fakeHost(picked);
    let enhanced = 0;
    const r = await importDocumentFiles({ ...base, mode: "GENERIC_FILE_IMPORT" }, { host, enhance: async (f) => { enhanced++; return f; } });
    assert.ok(r.ok); if (!r.ok) return;
    assert.equal(enhanced, 0);
    assert.deepEqual(r.files.map((f) => [f.name, f.type, f.size]), picked.map((f) => [f.name, f.type, f.size]));
    for (let i = 0; i < picked.length; i++) assert.deepEqual(await read(r.files[i]), await read(picked[i]), picked[i].name);
  });

  it("paper sections: names kept and the Clinic enhance step runs once per file", async () => {
    const picked = [mk("lab one.pdf", "application/pdf", 300, 5), mk("lab two.jpg", "image/jpeg", 200, 6)];
    const { host } = fakeHost(picked);
    const seen: string[] = [];
    const r = await importDocumentFiles({ ...base, mode: "DOCUMENT_SCAN" }, { host, enhance: async (f) => { seen.push(f.name); return new File([f], `e-${f.name}`, { type: f.type }); } });
    assert.ok(r.ok); if (!r.ok) return;
    assert.deepEqual(seen, ["lab one.pdf", "lab two.jpg"]);
    assert.deepEqual(r.files.map((f) => f.name), ["e-lab one.pdf", "e-lab two.jpg"]);
  });

  it("keep-original paper modes (consent, historical) and every original mode skip enhance", async () => {
    for (const mode of ["CONSENT_DOCUMENT", "HISTORICAL_RECORD", "CLINICAL_ORIGINAL", "AESTHETICS_ORIGINAL", "GENERIC_FILE_IMPORT"] as const) {
      const f = mk("a.jpg", "image/jpeg", 64, 9);
      let enhanced = 0;
      const r = await importDocumentFiles({ ...base, mode }, { host: fakeHost([f]).host, enhance: async (x) => { enhanced++; return x; } });
      assert.ok(r.ok, mode); if (!r.ok) continue;
      assert.equal(enhanced, 0, mode);
      assert.deepEqual(await read(r.files[0]), await read(f), mode);
    }
  });

  it("DICOM and calibrated 3D modes are refused by the SDK policy, not picked around", async () => {
    const r = await importDocumentFiles({ ...base, mode: "CALIBRATED_3D_CAPTURE" }, { host: fakeHost([mk("a.jpg", "image/jpeg", 8, 1)]).host, enhance: async (f) => f });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, "IMPORT_NOT_ALLOWED_FOR_MODE");
  });

  it("a type the paper mode does not allow fails with MIME_NOT_ALLOWED and returns no files", async () => {
    const r = await importDocumentFiles({ ...base, mode: "DOCUMENT_SCAN" }, { host: fakeHost([mk("a.gif", "image/gif", 8, 1)]).host, enhance: async (f) => f });
    assert.deepEqual(r, { ok: false, cancelled: false, code: "MIME_NOT_ALLOWED" });
  });

  it("cancel (null or empty) is reported as cancelled", async () => {
    for (const files of [null, []]) {
      const r = await importDocumentFiles({ ...base, mode: "DOCUMENT_SCAN" }, { host: fakeHost(files).host, enhance: async (f) => f });
      assert.deepEqual(r, { ok: false, cancelled: true, code: null });
    }
  });

  it("opens the chooser synchronously (browser user-gesture rule) with the mode accept list and multiple flag", async () => {
    const { host, picks } = fakeHost([mk("a.pdf", "application/pdf", 8, 1)]);
    const p = importDocumentFiles({ ...base, mode: "PRESCRIPTION_SCAN", multiple: false }, { host, enhance: async (f) => f });
    assert.equal(picks.length, 1, "pickFiles must already have been called before any await");
    assert.equal(picks[0].multiple, false);
    assert.match(picks[0].accept, /application\/pdf/);
    await p;
  });

  it("a file that failed a later check releases nothing to the caller (all or none)", async () => {
    const r = await importDocumentFiles({ ...base, mode: "DOCUMENT_SCAN" }, { host: fakeHost([mk("a.pdf", "application/pdf", 8, 1), mk("b.txt", "text/plain", 8, 2)]).host, enhance: async (f) => f });
    assert.equal(r.ok, false);
  });
});

describe("kill switch off: previous picker behaviour, SDK adapter not used", () => {
  it("uses the legacy accept list, returns the picked files untouched and never enhances", async () => {
    const picked = [mk("a.txt", "text/plain", 12, 1), mk("b.gif", "image/gif", 12, 2)];
    const { host, picks } = fakeHost(picked);
    let enhanced = 0;
    const r = await importDocumentFiles({ ...base, mode: "DOCUMENT_SCAN", sdkEnabled: false }, { host, enhance: async (f) => { enhanced++; return f; } });
    assert.ok(r.ok); if (!r.ok) return;
    assert.equal(enhanced, 0);
    assert.equal(picks[0].accept, LEGACY_PICKER_ACCEPT);
    assert.deepEqual(r.files, picked);
  });
});

describe("callers use the SDK picker, no raw file input (CW-03, CW-04, CW-06)", () => {
  const src = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
  const files = ["../../components/patient-clinical-section-upload.tsx", "../../components/pending-document-attachments.tsx", "../../features/patients/encounter-profile-documents.tsx"];
  it("no raw file input and the mode comes from the section", () => {
    for (const f of files) {
      const s = src(f);
      assert.doesNotMatch(s, /type=["']file["']/, f);
      assert.match(s, /pickDocumentFiles\(/, f);
      assert.match(s, /importModeForDocumentCategory\(|mode: "(DOCUMENT_SCAN|PRESCRIPTION_SCAN|GENERIC_FILE_IMPORT)"/, f);
    }
  });
});

describe("UX_SPEC checks that apply to the picker slice", () => {
  it("A-09: no file name or content reaches the console during an import, a failure or a cancel", async () => {
    const lines: string[] = [];
    const orig = { log: console.log, info: console.info, warn: console.warn, error: console.error, debug: console.debug };
    for (const k of Object.keys(orig) as (keyof typeof orig)[]) console[k] = (...a: unknown[]) => { lines.push(a.map(String).join(" ")); };
    try {
      await importDocumentFiles({ ...base, mode: "GENERIC_FILE_IMPORT" }, { host: fakeHost([mk("Patient Jane Doe scan.pdf", "application/pdf", 20, 1)]).host, enhance: async (f) => f });
      await importDocumentFiles({ ...base, mode: "DOCUMENT_SCAN" }, { host: fakeHost([mk("Patient Jane Doe.gif", "image/gif", 20, 1)]).host, enhance: async (f) => f });
      await importDocumentFiles({ ...base, mode: "DOCUMENT_SCAN" }, { host: fakeHost(null).host, enhance: async (f) => f });
    } finally { Object.assign(console, orig); }
    assert.deepEqual(lines, []);
  });
  it("A-01 / A-03 / RTL: the replaced pickers are real buttons with a visible translated label and no physical left/right classes", () => {
    const src = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
    const pending = src("../../components/pending-document-attachments.tsx");
    assert.match(pending, /<Button[^>]*onClick=\{\(\) => void pickFiles\(row\.id, row\.category\)\}[\s\S]*?t\("patients\.uploadDocuments"/);
    for (const f of ["../../components/pending-document-attachments.tsx", "../../components/patient-clinical-section-upload.tsx", "../../features/patients/encounter-profile-documents.tsx"]) {
      const s = src(f);
      assert.doesNotMatch(s, /\b(ml|mr|pl|pr|left|right)-\d/, f);
    }
  });
});
