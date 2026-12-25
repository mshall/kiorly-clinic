import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WebHost } from "@kiorly/document-capture/web";
import { importDocumentFiles } from "./import-files";
import { importModeForVerificationDocument } from "./verification-documents";

/** CW-12 (clinician verification documents). Synthetic files only. */
const bytes = (n: number, seed: number) => Uint8Array.from({ length: n }, (_, i) => (i * 11 + seed) & 255);
const mk = (name: string, type: string, n: number, seed: number) => new File([bytes(n, seed) as BlobPart], name, { type, lastModified: 1_700_000_000_000 });
const hostOf = (files: File[] | null): WebHost => ({
  cameraCapture: false,
  pickFiles: async () => files,
  createObjectUrl: () => "blob:fake",
  revokeObjectUrl: () => undefined,
  makeFile: (b, mime) => new File([b as BlobPart], "x", { type: mime }),
});
const read = async (f: File) => [...new Uint8Array(await f.arrayBuffer())];
const base = { locale: "en" as const, multiple: false, sdkEnabled: true };
const src = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

describe("importModeForVerificationDocument (CW-12 section-to-mode map)", () => {
  it("credential paper documents use ID_DOCUMENT", () => {
    for (const k of ["SYNDICATE_CARD", "SPECIALTY_CERTIFICATE", "CLINIC_LICENCE", "MOH_LICENCE", "CRIMINAL_RECORD_CERT"]) assert.equal(importModeForVerificationDocument(k), "ID_DOCUMENT", k);
  });
  it("photographs of a person are clinical originals, never transformed", () => {
    for (const k of ["PROFILE_PHOTO", "ID_SELFIE"]) assert.equal(importModeForVerificationDocument(k), "CLINICAL_ORIGINAL", k);
  });
  it("unknown, empty and prototype keys fall to GENERIC_FILE_IMPORT (ambiguous = original)", () => {
    for (const k of ["SOMETHING_NEW", "", null, undefined, "toString", "__proto__", "constructor"]) assert.equal(importModeForVerificationDocument(k), "GENERIC_FILE_IMPORT", String(k));
  });
});

describe("CW-12 import through the SDK adapter", () => {
  it("profile photo and selfie: byte identical, name and type kept, enhance never runs", async () => {
    for (const kind of ["PROFILE_PHOTO", "ID_SELFIE"]) {
      const f = mk("me.jpg", "image/jpeg", 700, 3);
      let enhanced = 0;
      const r = await importDocumentFiles({ ...base, mode: importModeForVerificationDocument(kind) }, { host: hostOf([f]), enhance: async (x) => { enhanced++; return x; } });
      assert.ok(r.ok, kind); if (!r.ok) continue;
      assert.equal(enhanced, 0, kind);
      assert.deepEqual([r.files[0].name, r.files[0].type, r.files[0].size], ["me.jpg", "image/jpeg", 700], kind);
      assert.deepEqual(await read(r.files[0]), await read(f), kind);
    }
  });
  it("a PDF credential keeps its name and type; the bytes pass through the Clinic post step only once", async () => {
    const f = mk("syndicate card.pdf", "application/pdf", 400, 5);
    let enhanced = 0;
    const r = await importDocumentFiles({ ...base, mode: importModeForVerificationDocument("SYNDICATE_CARD") }, { host: hostOf([f]), enhance: async (x) => { enhanced++; return x; } });
    assert.ok(r.ok); if (!r.ok) return;
    assert.equal(enhanced, 1);
    assert.deepEqual(await read(r.files[0]), await read(f));
    assert.equal(r.files[0].name, "syndicate card.pdf");
  });
  it("unknown kind keeps any file as picked (generic import)", async () => {
    const f = mk("odd.bin", "application/octet-stream", 33, 9);
    const r = await importDocumentFiles({ ...base, mode: importModeForVerificationDocument("NEW_KIND") }, { host: hostOf([f]), enhance: async () => { throw new Error("must not run"); } });
    assert.ok(r.ok); if (!r.ok) return;
    assert.deepEqual(await read(r.files[0]), await read(f));
  });
  it("a profile photo that is not an image is refused by the SDK, not uploaded", async () => {
    const r = await importDocumentFiles({ ...base, mode: importModeForVerificationDocument("PROFILE_PHOTO") }, { host: hostOf([mk("x.pdf", "application/pdf", 8, 1)]), enhance: async (f) => f });
    assert.deepEqual(r, { ok: false, cancelled: false, code: "MIME_NOT_ALLOWED" });
  });
  it("kill switch off: legacy accept list for the old control, files untouched", async () => {
    const f = mk("a.pdf", "application/pdf", 12, 1);
    const picks: string[] = [];
    const host: WebHost = { ...hostOf([f]), pickFiles: async (req) => { picks.push(req.accept); return [f]; } };
    const r = await importDocumentFiles({ ...base, sdkEnabled: false, mode: "ID_DOCUMENT", legacyAccept: "application/pdf,image/jpeg,image/png,image/webp" }, { host, enhance: async () => { throw new Error("must not run"); } });
    assert.ok(r.ok); if (!r.ok) return;
    assert.deepEqual(picks, ["application/pdf,image/jpeg,image/png,image/webp"]);
    assert.deepEqual(r.files, [f]);
  });
});

describe("CW-12 screen wiring and UX_SPEC checks", () => {
  const page = src("../../features/clinicians/clinician-verification-page.tsx");
  it("no raw file input; the SDK picker is called from the click handler with the per-kind mode", () => {
    assert.doesNotMatch(page, /type=["']file["']/);
    assert.match(page, /pickDocumentFiles\(/);
    assert.match(page, /importModeForVerificationDocument\(/);
    assert.match(page, /multiple: false/);
  });
  it("the control is a labelled button naming the document, errors are translated, no physical left/right classes", () => {
    assert.match(page, /onClick=\{\(\) => void onPick\(kind\)\}/);
    assert.match(page, /<Button type="button"[^>]*aria-label=\{props\.ariaLabel\}/);
    assert.match(page, /ariaLabel=\{t\("verification\.uploadFor"/);
    assert.match(page, /captureErrorText\(/);
    assert.doesNotMatch(page, /\b(ml|mr|pl|pr|left|right)-\d/);
  });
  it("uploadFor exists in ar, en, fr and es", () => {
    for (const l of ["ar", "en", "fr", "es"]) {
      const d = JSON.parse(src(`../../locales/${l}.json`));
      assert.match(d.verification.uploadFor, /\{\{doc\}\}/, l);
    }
  });
  it("no file name or content reaches the console on import, refusal or cancel (A-09)", async () => {
    const lines: string[] = [];
    const orig = { log: console.log, info: console.info, warn: console.warn, error: console.error, debug: console.debug };
    for (const k of Object.keys(orig) as (keyof typeof orig)[]) console[k] = (...a: unknown[]) => { lines.push(a.map(String).join(" ")); };
    try {
      await importDocumentFiles({ ...base, mode: "ID_DOCUMENT" }, { host: hostOf([mk("Dr Jane Doe card.pdf", "application/pdf", 20, 1)]), enhance: async (f) => f });
      await importDocumentFiles({ ...base, mode: "CLINICAL_ORIGINAL" }, { host: hostOf([mk("Dr Jane Doe.pdf", "application/pdf", 20, 1)]), enhance: async (f) => f });
      await importDocumentFiles({ ...base, mode: "ID_DOCUMENT" }, { host: hostOf(null), enhance: async (f) => f });
    } finally { Object.assign(console, orig); }
    assert.deepEqual(lines, []);
  });
});
