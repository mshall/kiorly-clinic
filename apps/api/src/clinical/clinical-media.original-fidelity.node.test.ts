/**
 * Clinical-integrity guard (W359 / DC-11), server side: a clinical original is stored BYTE-IDENTICAL.
 * The Document Capture standard forbids every document-scan transformation (perspective correction, enhancement, lossy recompression, metadata strip)
 * on clinical originals. `storeClinicalMedia` is the one write path for wound, nurse-order and physio photographs; this test drives the real code,
 * the malware-scanning wrapper (scanning off, the default pass-through) and the local blob store, then reads the object back.
 * Synthetic bytes only: tiny files with the signature, an EXIF block (with a GPS-style tag) and trailing data a re-encoder would drop.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { LocalUploadBlobStorage } from "../storage/local-upload-blob.storage";
import { ScanningUploadBlobStorage } from "../storage/scanning-upload-blob.storage";
import { MEDIA_ROUTE_LIMIT, readClinicalMedia, storeClinicalMedia } from "./clinical-media";

const exif = Buffer.concat([Buffer.from([0xff, 0xe1, 0x00, 0x30]), Buffer.from("Exif\0\0", "binary"), Buffer.from("MM\0*GPSLatitude=synthetic;Orientation=6;Make=SyntheticCam", "latin1")]);
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), exif, Buffer.alloc(2048, 0x5a), Buffer.from([0xff, 0xd9]), Buffer.from("TRAILER-A-RE-ENCODER-WOULD-DROP")]);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("tEXtGPS\0synthetic"), Buffer.alloc(1024, 0x11)]);
const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0x20, 0x04, 0x00, 0x00]), Buffer.from("WEBPVP8 "), Buffer.alloc(1024, 0x22)]);
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

async function readAll(s: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of s) chunks.push(Buffer.from(c as Buffer));
  return Buffer.concat(chunks);
}

describe("clinical originals are stored byte-identical", () => {
  let root = "";
  const setup = async () => {
    root = await mkdtemp(join(tmpdir(), "clinical-original-"));
    // The scanning wrapper is the production choke point; with scanning off it must be a pure pass-through.
    return new ScanningUploadBlobStorage(new LocalUploadBlobStorage(root), {} as never, () => false);
  };
  after(async () => { if (root) await rm(root, { recursive: true, force: true }); });

  for (const [name, bytes, type] of [["JPEG with EXIF and GPS-style tag and trailing data", jpeg, "image/jpeg"], ["PNG with a text chunk", png, "image/png"], ["WebP", webp, "image/webp"]] as const) {
    it(`${name}: stored object equals the upload, hash recorded is the hash of the original`, async () => {
      const storage = await setup();
      const stored = await storeClinicalMedia(storage, "tenant-a", "CLINICAL_PHOTO", { buffer: bytes });
      assert.equal(stored.contentType, type);
      assert.equal(stored.sizeBytes, bytes.length);
      assert.equal(stored.sha256, sha(bytes));
      const onDisk = await readFile(join(root, "clinical-media", stored.key));
      assert.ok(onDisk.equals(bytes), "bytes on disk differ from the uploaded original");
      const viaApi = await readAll(await readClinicalMedia(storage, "tenant-a", stored.key));
      assert.ok(viaApi.equals(bytes), "bytes served back differ from the uploaded original");
      assert.equal(sha(viaApi), stored.sha256);
    });
  }

  it("the EXIF block, the GPS-style tag and the trailing bytes survive (a metadata strip or re-encode would remove them)", async () => {
    const storage = await setup();
    const stored = await storeClinicalMedia(storage, "tenant-a", "CLINICAL_PHOTO", { buffer: jpeg });
    const back = await readFile(join(root, "clinical-media", stored.key));
    assert.ok(back.includes(Buffer.from("GPSLatitude=synthetic")));
    assert.ok(back.includes(Buffer.from("Exif\0\0", "binary")));
    assert.ok(back.includes(Buffer.from("TRAILER-A-RE-ENCODER-WOULD-DROP")));
  });

  it("the test can fail: a metadata-stripped copy of the same image is NOT equal (negative control)", () => {
    const stripped = Buffer.concat([jpeg.subarray(0, 3), jpeg.subarray(3 + exif.length)]);
    assert.ok(!stripped.equals(jpeg));
    assert.notEqual(sha(stripped), sha(jpeg));
  });

  it("an upload over the clinical photo limit is refused, never shrunk", async () => {
    const storage = await setup();
    const big = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(MEDIA_ROUTE_LIMIT.CLINICAL_PHOTO + 1, 1)]);
    await assert.rejects(() => storeClinicalMedia(storage, "tenant-a", "CLINICAL_PHOTO", { buffer: big }), /larger than/);
  });

  it("an unsupported type is refused, never converted", async () => {
    const storage = await setup();
    await assert.rejects(() => storeClinicalMedia(storage, "tenant-a", "CLINICAL_PHOTO", { buffer: Buffer.from("GIF89a-not-a-clinical-photo") }), /Allowed/);
  });
});
