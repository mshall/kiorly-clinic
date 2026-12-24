// Fixture tests for the Document Capture fitness rule (W359 / DC-11). Synthetic source text only.
// Sparse-checkout safe: the real-tree part runs only when the web app sources are present.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  evaluate, listFiles, main, runScan, scanSource, stripComments, validateAllowlist, PERMANENT_CLASSES, SIGNAL_IDS,
} from "./document-capture-fitness.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..");
const TODAY = "2026-12-26";

const counts = (src) => {
  const c = {};
  for (const h of scanSource(src).hits) if (!h.exempt) c[h.signal] = (c[h.signal] ?? 0) + 1;
  return c;
};
const entry = (over = {}) => ({
  id: "T-01", file: "apps/web/src/a.tsx", signals: { FILE_INPUT: 1 }, class: "MIGRATE_TO_SDK", owner: "DC-10", expiry: "2027-06-30", expiryRef: "tracker DC-10", ...over,
});
const scan = (files) => Object.fromEntries(Object.entries(files).map(([f, s]) => [f, scanSource(s)]));
const allow = (...entries) => ({ version: 1, entries });

describe("signals (what counts as a capture site)", () => {
  it("detects a document file input, a capture attribute and a canvas encode", () => {
    assert.deepEqual(counts(`<input type="file" accept="image/*,application/pdf" capture="environment" />`), { FILE_INPUT: 1, CAPTURE_ATTR: 1 });
    assert.deepEqual(counts(`canvas.toBlob(cb, "image/jpeg", 0.8)`), { CANVAS_ENCODE: 1 });
    assert.deepEqual(counts(`const i = document.createElement("input"); i.type = "file";`), { FILE_INPUT: 1 });
    assert.deepEqual(counts(`const x = { type: "file" };`), { FILE_INPUT: 1 });
  });
  it("detects web and native camera, picker and scanner entry points", () => {
    assert.deepEqual(counts(`navigator.mediaDevices.getUserMedia({ video: true })`), { GET_USER_MEDIA: 1 });
    assert.deepEqual(counts(`const c = new ImageCapture(track); await c.takePhoto()`), { IMAGE_CAPTURE_API: 2 });
    assert.deepEqual(counts(`import { CameraView } from "expo-camera";\nawait cam.takePictureAsync({ quality: 1 });`), { RN_CAMERA_IMPORT: 1, RN_TAKE_PICTURE: 1 });
    assert.deepEqual(counts(`import { CameraView } from 'react-native-vision-camera';`), { RN_CAMERA_IMPORT: 1 });
    assert.deepEqual(counts(`import * as ImagePicker from "expo-image-picker"; ImagePicker.launchCameraAsync({})`), { RN_PICKER_IMPORT: 1, RN_TAKE_PICTURE: 1 });
    assert.deepEqual(counts(`import * as DP from "expo-document-picker";`), { RN_PICKER_IMPORT: 1 });
    assert.deepEqual(counts(`import S from "react-native-document-scanner-plugin";`), { SCANNER_LIB: 1 });
  });
  it("ignores comments, so documentation that names an API is not a site", () => {
    assert.deepEqual(counts(`// uses getUserMedia and type="file"\n/* canvas.toBlob( x ) */\n/**\n * capture="environment"\n */\nconst a = 1;`), {});
    assert.deepEqual(counts(`const u = "http://x.test/a"; navigator.mediaDevices.getUserMedia(x)`), { GET_USER_MEDIA: 1 });
    assert.equal(stripComments("a\n/* x\ny */\nb").split("\n").length, 4); // line numbers stay stable
  });
  it("does not flag QR generation or a plain image element", () => {
    assert.deepEqual(counts(`QRCode.toDataURL(text, { width: 200 }); <img src={u} />`), {});
  });
});

describe("exemption by detection", () => {
  it("a QR or barcode scanner file is exempt (web and native)", () => {
    const web = scanSource(`const d = new BarcodeDetector({ formats: ["qr_code"] }); await navigator.mediaDevices.getUserMedia({ video: true });`);
    assert.deepEqual(web.hits.filter((h) => !h.exempt), []);
    assert.equal(web.hits.find((h) => h.signal === "GET_USER_MEDIA").exempt, "QR_BARCODE");
    const rn = scanSource(`import { CameraView } from "expo-camera";\n<CameraView barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={f} />`);
    assert.deepEqual(rn.hits.filter((h) => !h.exempt), []);
  });
  it("a barcode mark does NOT exempt a file that also takes pictures, picks images or has a file input", () => {
    for (const extra of [`await cam.takePictureAsync({})`, `<input type="file" accept="image/*" />`, `canvas.toBlob(cb)`, `import * as P from "expo-image-picker";`]) {
      const r = scanSource(`import { CameraView } from "expo-camera"; const b = "onBarcodeScanned"; ${extra}`);
      assert.ok(r.hits.some((h) => !h.exempt && (h.signal === "RN_CAMERA_IMPORT")), extra);
    }
  });
  it("a data-only file input is exempt, a document or text one is not", () => {
    assert.deepEqual(counts(`<input type="file" accept=".csv,.xlsx" />`), {});
    assert.deepEqual(counts(`<input\n type="file"\n accept="text/csv,application/json"\n/>`), {});
    assert.deepEqual(counts(`<input type="file" accept="audio/*" />`), {});
    assert.deepEqual(counts(`<input type="file" accept=".csv,application/pdf" />`), { FILE_INPUT: 1 });
    assert.deepEqual(counts(`<input type="file" accept="text/plain" />`), { FILE_INPUT: 1 });
    assert.deepEqual(counts(`<input type="file" />`), { FILE_INPUT: 1 });
  });
});

describe("new unauthorised implementations fail", () => {
  it("a new file with a document camera or picker is rejected with a clear message", () => {
    for (const src of [`<input type="file" accept="image/*" capture="environment" />`, `import { CameraView } from "expo-camera";`, `navigator.mediaDevices.getUserMedia({ video: true })`, `canvas.toBlob(cb)`]) {
      const r = evaluate(scan({ "apps/web/src/new-scanner.tsx": src }), allow(), TODAY);
      assert.ok(r.errors.some((e) => e.startsWith("NEW unauthorised document capture implementation: apps/web/src/new-scanner.tsx")), src);
    }
  });
  it("a new site in an allowlisted file fails (no raised threshold)", () => {
    const two = `<input type="file" accept="application/pdf" /><input type="file" accept="image/*" />`;
    const r = evaluate(scan({ "apps/web/src/a.tsx": two }), allow(entry()), TODAY);
    assert.ok(r.errors.some((e) => e.includes("NEW capture site in allowlisted file") && e.includes("FILE_INPUT 2 found, 1 allowed")));
  });
  it("a new kind of site in an allowlisted file fails", () => {
    const r = evaluate(scan({ "apps/web/src/a.tsx": `<input type="file" accept="image/*" capture="user" />` }), allow(entry()), TODAY);
    assert.ok(r.errors.some((e) => e.includes("CAPTURE_ATTR 1 found, 0 allowed")));
  });
  it("an allowlisted file with exactly its recorded sites passes", () => {
    assert.deepEqual(evaluate(scan({ "apps/web/src/a.tsx": `<input type="file" accept="image/*" />` }), allow(entry()), TODAY).errors, []);
  });
});

describe("ratchet and hygiene", () => {
  it("a removed site or removed file leaves a stale entry that fails until it is deleted", () => {
    assert.ok(evaluate(scan({ "apps/web/src/a.tsx": `const x = 1;` }), allow(entry()), TODAY).errors.some((e) => e.startsWith("stale allowlist entry T-01")));
    assert.ok(evaluate(scan({}), allow(entry()), TODAY).errors.some((e) => e.startsWith("stale allowlist entry T-01")));
    assert.ok(evaluate(scan({ "apps/web/src/a.tsx": `<input type="file" accept="image/*" />` }), allow(entry({ signals: { FILE_INPUT: 2 } })), TODAY).errors.some((e) => e.startsWith("stale allowlist count")));
  });
  it("an expired migration entry fails, an unexpired one passes", () => {
    const s = scan({ "apps/web/src/a.tsx": `<input type="file" accept="image/*" />` });
    assert.ok(evaluate(s, allow(entry({ expiry: "2026-12-01" })), TODAY).errors.some((e) => e.startsWith("EXPIRED allowlist entry T-01")));
    assert.deepEqual(evaluate(s, allow(entry({ expiry: "2026-12-26" })), TODAY).errors, []);
  });
  it("rejects wildcards, duplicates, missing owner or expiry, unknown class and signal, bad counts", () => {
    const bad = (e) => validateAllowlist(allow(entry(), e)).length > 0;
    assert.ok(bad(entry({ id: "T-02", file: "apps/web/src/*.tsx" })));
    assert.ok(bad(entry({ id: "T-02" }))); // same file twice
    assert.ok(bad(entry({ id: "T-02", file: "b.tsx", owner: "" })));
    assert.ok(bad(entry({ id: "T-02", file: "b.tsx", expiry: null })));
    assert.ok(bad(entry({ id: "T-02", file: "b.tsx", expiry: "soon" })));
    assert.ok(bad(entry({ id: "T-02", file: "b.tsx", expiryRef: "" })));
    assert.ok(bad(entry({ id: "T-02", file: "b.tsx", class: "ANYTHING" })));
    assert.ok(bad(entry({ id: "T-02", file: "b.tsx", signals: { NOPE: 1 } })));
    assert.ok(bad(entry({ id: "T-02", file: "b.tsx", signals: { FILE_INPUT: 0 } })));
    assert.ok(bad(entry({ id: "T-01", file: "b.tsx" }))); // duplicate id
    assert.ok(bad(entry({ id: "T-02", file: "b.tsx", class: "QR_BARCODE", expiry: "2027-01-01" }))); // permanent class carries no date
  });
  it("every permanent exemption class is accepted with an owner and a reason", () => {
    for (const cls of PERMANENT_CLASSES) assert.deepEqual(validateAllowlist(allow(entry({ class: cls, expiry: null, expiryRef: "exempt: reviewed by DC-15" }))), [], cls);
  });
});

describe("clinical-integrity guard (static): originals are never transformed", () => {
  const clinical = (over = {}) => entry({ id: "T-09", file: "apps/web/src/photo.tsx", class: "CLINICAL_PHOTOGRAPHY", expiry: null, expiryRef: "exempt: raw camera, reviewed by DC-15", signals: { FILE_INPUT: 1, CAPTURE_ATTR: 1 }, ...over });
  const raw = `<input type="file" accept="image/*" capture="environment" />`;
  it("a clinical photography file with a raw camera input passes", () => {
    assert.deepEqual(evaluate(scan({ "apps/web/src/photo.tsx": raw }), allow(clinical()), TODAY).errors, []);
  });
  it("fails when a clinical, Aesthetics-calibrated or DICOM file encodes an image on a canvas", () => {
    for (const cls of ["CLINICAL_PHOTOGRAPHY", "AESTHETICS_CALIBRATED", "DICOM_IMAGING"]) {
      const src = `${raw}\ncanvas.toBlob(cb, "image/jpeg", 0.6)`;
      const r = evaluate(scan({ "apps/web/src/photo.tsx": src }), allow(clinical({ class: cls, signals: { FILE_INPUT: 1, CAPTURE_ATTR: 1, CANVAS_ENCODE: 1 } })), TODAY);
      assert.ok(r.errors.some((e) => e.startsWith("CLINICAL INTEGRITY") && e.includes("encodes an image on a canvas")), cls);
    }
  });
  it("fails when a clinical file imports an enhance, crop or camera-capture helper", () => {
    for (const imp of [`import { enhanceImageForUpload } from "@/lib/enhance-image";`, `import { getCroppedImageFile } from "@/lib/crop-image";`, `import { captureFromCamera } from "@/lib/camera-capture";`]) {
      const r = evaluate(scan({ "apps/web/src/photo.tsx": `${imp}\n${raw}` }), allow(clinical()), TODAY);
      assert.ok(r.errors.some((e) => e.startsWith("CLINICAL INTEGRITY") && e.includes("helper")), imp);
    }
  });
  it("fails when a clinical file asks for lossy capture quality (the nurse photo finding F-1), passes at full quality", () => {
    for (const lossy of [`cam.takePictureAsync({ quality: 0.6 })`, `cam.takePictureAsync({ quality: .8, skipProcessing: false })`, `ImagePicker.launchCameraAsync({ quality: 0.5 })`, `x({ compressImageQuality: 0.7 })`, `x({ quality: 0 })`]) {
      const r = evaluate(scan({ "apps/web/src/photo.tsx": `${raw}\n${lossy}` }), allow(clinical()), TODAY);
      assert.ok(r.errors.some((e) => e.startsWith("CLINICAL INTEGRITY") && e.includes("lossy compression")), lossy);
    }
    for (const full of [`cam.takePictureAsync({ quality: 1, skipProcessing: true })`, `x({ quality: 1.0 })`, `const quality = 0.6; // not an option object`]) {
      const errs = evaluate(scan({ "apps/web/src/photo.tsx": `${raw}\n${full}` }), allow(clinical()), TODAY).errors;
      assert.deepEqual(errs.filter((e) => e.startsWith("CLINICAL INTEGRITY")), [], full);
    }
  });
  it("lossy quality is not an error for a document file (documents may be optimised by the SDK)", () => {
    assert.deepEqual(evaluate(scan({ "apps/web/src/a.tsx": `<input type="file" accept="image/*" />\nx({ quality: 0.8 })` }), allow(entry()), TODAY).errors, []);
  });
  it("a document (migration) file may use those helpers: the rule is about originals only", () => {
    const r = evaluate(scan({ "apps/web/src/a.tsx": `import { x } from "@/lib/enhance-image";\n<input type="file" accept="image/*" />` }), allow(entry()), TODAY);
    assert.deepEqual(r.errors, []);
  });
});

describe("scanner over a directory tree", () => {
  const tree = mkdtempSync(join(tmpdir(), "dcfit-"));
  const put = (rel, text) => { mkdirSync(dirname(join(tree, rel)), { recursive: true }); writeFileSync(join(tree, rel), text); };
  put("apps/web/src/a.tsx", `<input type="file" accept="image/*" />`);
  put("apps/web/src/a.test.tsx", `<input type="file" />`);
  put("apps/web/src/__tests__/b.tsx", `<input type="file" />`);
  put("apps/web/src/node_modules/x/c.js", `getUserMedia(`);
  put("packages/document-capture/src/adapter.ts", `import { CameraView } from "expo-camera";`);
  put("packages/other/src/d.ts", `import { CameraView } from "expo-camera";`);
  const cfg = { roots: ["apps/web/src", "packages"], sdkHomes: ["packages/document-capture"], ignoreFiles: [] };
  it("skips tests, mocks, dependencies and the SDK home, and finds the rest", () => {
    assert.deepEqual(Object.keys(runScan(tree, cfg)).sort(), ["apps/web/src/a.tsx", "packages/other/src/d.ts"]);
    assert.deepEqual(listFiles(tree, "apps/web/src"), ["apps/web/src/a.tsx"]);
  });
  it("the CLI exits 1 on a new implementation and 0 once it is registered; 2 when a root is missing", () => {
    writeFileSync(join(tree, "cfg.json"), JSON.stringify(cfg));
    const run = (a) => main(["--repo", tree, "--config", join(tree, "cfg.json"), "--allowlist", join(tree, "allow.json"), "--today", TODAY, ...a]);
    const quiet = (f) => { const e = console.error, l = console.log; console.error = () => {}; console.log = () => {}; try { return f(); } finally { console.error = e; console.log = l; } };
    writeFileSync(join(tree, "allow.json"), JSON.stringify(allow()));
    assert.equal(quiet(() => run([])), 1);
    writeFileSync(join(tree, "allow.json"), JSON.stringify(allow(
      entry({ id: "T-1", file: "apps/web/src/a.tsx" }),
      entry({ id: "T-2", file: "packages/other/src/d.ts", signals: { RN_CAMERA_IMPORT: 1 } }),
    )));
    assert.equal(quiet(() => run([])), 0);
    writeFileSync(join(tree, "cfg.json"), JSON.stringify({ ...cfg, roots: ["missing/root"] }));
    assert.equal(quiet(() => run([])), 2);
    rmSync(tree, { recursive: true, force: true });
  });
});

describe("the committed Clinic allowlist", () => {
  const allowFile = JSON.parse(readFileSync(join(here, "document-capture-allowlist.json"), "utf8"));
  const config = JSON.parse(readFileSync(join(here, "document-capture-fitness.config.json"), "utf8"));
  it("is well formed: owner, expiry or exemption reference on every row, exact files, known signals", () => {
    assert.deepEqual(validateAllowlist(allowFile), []);
    assert.ok(allowFile.entries.length > 0);
    for (const e of allowFile.entries) assert.ok(Object.keys(e.signals).every((s) => SIGNAL_IDS.includes(s)));
  });
  it("matches the real source tree exactly (skipped only in the sparse CI job without app sources)", { skip: !existsSync(join(repoRoot, "apps/web/src")) }, () => {
    const r = evaluate(runScan(repoRoot, config), allowFile, new Date().toISOString().slice(0, 10));
    assert.deepEqual(r.errors, []);
  });
  it("mutation proof on the real tree: a new document input and a clinical canvas encode are caught", { skip: !existsSync(join(repoRoot, "apps/web/src")) }, () => {
    const real = runScan(repoRoot, config);
    const mutated = { ...real, "apps/web/src/features/new/new-scan.tsx": scanSource(`<input type="file" accept="image/*" capture="environment" />`) };
    assert.ok(evaluate(mutated, allowFile, TODAY).errors.some((e) => e.startsWith("NEW unauthorised")));
    const wound = "apps/web/src/features/nurse/wounds-page.tsx";
    const text = readFileSync(join(repoRoot, wound), "utf8") + "\ncanvas.toBlob(cb, 'image/jpeg', 0.6)";
    assert.ok(evaluate({ ...real, [wound]: scanSource(text) }, allowFile, TODAY).errors.some((e) => e.startsWith("CLINICAL INTEGRITY")));
  });
});
